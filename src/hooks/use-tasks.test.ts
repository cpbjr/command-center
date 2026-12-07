// @vitest-environment happy-dom
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

// Supabase is replaced by a small in-memory fake. Shape notes:
// - contractBusinessId -> from("wpa_businesses").select().eq().maybeSingle()
// - template read      -> from("wpa_tasks").select().eq("is_template", true).not()
// - create             -> from("wpa_tasks").insert(row).select().single()
// - template insert    -> from("wpa_tasks").insert(row)  (awaited directly)
// - template stamp     -> from("wpa_tasks").update(...).eq(...)
const db = vi.hoisted(() => ({ from: vi.fn() }));

vi.mock("@/lib/supabase", () => ({ supabase: { from: db.from } }));

import { useCreateTask, useGenerateFromTemplates } from "./use-tasks";

function makeWrapper() {
  const client = new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: Infinity },
      mutations: { retry: false },
    },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return createElement(QueryClientProvider, { client }, children);
  }
  return Wrapper;
}

interface WireOptions {
  templates?: unknown[];
  contractBusiness?: Record<number, string | null>;
}

interface Wired {
  inserts: Record<string, unknown>[];
  contractLookups: number[];
}

function wire({ templates = [], contractBusiness = {} }: WireOptions = {}): Wired {
  const inserts: Record<string, unknown>[] = [];
  const contractLookups: number[] = [];

  db.from.mockImplementation((table: string) => {
    if (table === "wpa_contracts") {
      return {
        select: vi.fn(() => ({
          eq: vi.fn((_column: string, id: number) => {
            contractLookups.push(id);
            return {
              maybeSingle: vi.fn(async () => {
                const business = contractBusiness[id] ?? null;
                return {
                  data: business == null ? null : { business_id: business },
                  error: null,
                };
              }),
            };
          }),
        })),
      };
    }

    // wpa_tasks: one builder that covers the read and both write shapes.
    return {
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          not: vi.fn(async () => ({ data: templates, error: null })),
        })),
      })),
      insert: vi.fn((row: Record<string, unknown>) => {
        inserts.push(row);
        return {
          select: vi.fn(() => ({
            single: vi.fn(async () => ({ data: { id: inserts.length, ...row }, error: null })),
          })),
          then: (resolve: (value: unknown) => unknown) =>
            Promise.resolve({ error: null }).then(resolve),
        };
      }),
      update: vi.fn(() => ({
        eq: vi.fn(async () => ({ error: null })),
      })),
    };
  });

  return { inserts, contractLookups };
}

function template(overrides: Record<string, unknown> = {}) {
  return {
    id: 11,
    title: "Weekly check",
    description: null,
    category: "Marketing" as const,
    status: "todo" as const,
    priority: "medium" as const,
    contract_id: null,
    business_id: null,
    project_id: null,
    due_date: null,
    tags: [],
    assigned_to: "human" as const,
    recurrence_rule: "weekly:1",
    last_generated_at: null,
    is_template: true,
    ...overrides,
  };
}

beforeEach(() => {
  db.from.mockReset();
});

describe("useCreateTask business guard", () => {
  it("rejects a business-origin card with a blank business id without inserting", async () => {
    const { inserts, contractLookups } = wire();
    const { result } = renderHook(() => useCreateTask(), { wrapper: makeWrapper() });

    await expect(
      result.current.mutateAsync({
        title: "Orphan card",
        category: "Client Work",
        origin: "business",
        business_id: "   ",
      }),
    ).rejects.toThrow("A task created from a business must carry its business_id");

    expect(inserts).toHaveLength(0);
    expect(contractLookups).toHaveLength(0);
  });

  it("inserts the exact business id for a business-origin card", async () => {
    const { inserts, contractLookups } = wire();
    const { result } = renderHook(() => useCreateTask(), { wrapper: makeWrapper() });

    await result.current.mutateAsync({
      title: "Business card",
      category: "Client Work",
      origin: "business",
      business_id: "biz-real",
    });

    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({ business_id: "biz-real" });
    expect(inserts[0]).not.toHaveProperty("origin");
    // A business id is already present, so no contract read is needed.
    expect(contractLookups).toHaveLength(0);
  });

  it("resolves the contract's business for a contract-only card in one lookup", async () => {
    const { inserts, contractLookups } = wire({ contractBusiness: { 7: "biz-from-contract" } });
    const { result } = renderHook(() => useCreateTask(), { wrapper: makeWrapper() });

    await result.current.mutateAsync({
      title: "Contract card",
      category: "Client Work",
      contract_id: 7,
      business_id: null,
    });

    expect(inserts).toHaveLength(1);
    expect(inserts[0]).toMatchObject({ business_id: "biz-from-contract", contract_id: 7 });
    expect(contractLookups).toEqual([7]);
  });

  it("inserts a null business for a card with no origin, business, or contract", async () => {
    const { inserts, contractLookups } = wire();
    const { result } = renderHook(() => useCreateTask(), { wrapper: makeWrapper() });

    await expect(
      result.current.mutateAsync({ title: "Standalone card", category: "Backlog" }),
    ).resolves.toBeDefined();

    expect(inserts).toHaveLength(1);
    expect(inserts[0].business_id).toBeNull();
    expect(contractLookups).toHaveLength(0);
  });
});

describe("useGenerateFromTemplates business resolution", () => {
  it("resolves each template's business with a single contract lookup", async () => {
    const { inserts, contractLookups } = wire({
      templates: [
        template({ id: 1, business_id: "biz-direct", contract_id: null }),
        template({ id: 2, business_id: null, contract_id: 9 }),
        template({ id: 3, business_id: null, contract_id: null }),
      ],
      contractBusiness: { 9: "biz-from-contract" },
    });
    const { result } = renderHook(() => useGenerateFromTemplates(), {
      wrapper: makeWrapper(),
    });

    const count = await result.current.mutateAsync();

    expect(count).toBe(3);
    expect(inserts).toHaveLength(3);
    expect(inserts.map((row) => row.business_id)).toEqual([
      "biz-direct",
      "biz-from-contract",
      null,
    ]);
    // One contract lookup total, not one per generated card.
    expect(contractLookups).toEqual([9]);
  });
});
