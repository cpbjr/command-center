import { useState, type FormEvent } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { type Business, useUpdateBusiness } from '@/hooks/use-businesses'

interface LeadEditDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  business: Business | null
}

// Edits the four identity columns on wpa_businesses. Every field saves as
// typed, including a cleared one (empty string), so nothing is silently kept.
export function LeadEditDialog(props: LeadEditDialogProps) {
  // Mount the form only while open so each open starts from the live row and
  // no effect has to reset state.
  if (!props.open) return null
  return <LeadEditDialogForm {...props} />
}

function LeadEditDialogForm({ onOpenChange, business }: LeadEditDialogProps) {
  const updateBusiness = useUpdateBusiness()
  const [name, setName] = useState(business?.name ?? '')
  const [phone, setPhone] = useState(business?.phone ?? '')
  const [address, setAddress] = useState(business?.address ?? '')
  const [websiteUrl, setWebsiteUrl] = useState(business?.website_url ?? '')
  const [error, setError] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!business) return

    setError(null)
    try {
      await updateBusiness.mutateAsync({
        id: business.id,
        name,
        phone,
        address,
        website_url: websiteUrl,
      })
      onOpenChange(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save changes.')
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>Edit company</DialogTitle>
            <DialogDescription>
              Update the company name, phone, address and website.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-2">
            <div className="space-y-1">
              <label htmlFor="lead-edit-name" className="text-sm font-medium">
                Name
              </label>
              <Input
                id="lead-edit-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="organization"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="lead-edit-phone" className="text-sm font-medium">
                Phone
              </label>
              <Input
                id="lead-edit-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                autoComplete="tel"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="lead-edit-address" className="text-sm font-medium">
                Address
              </label>
              <Input
                id="lead-edit-address"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                autoComplete="street-address"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="lead-edit-website" className="text-sm font-medium">
                Website URL
              </label>
              <Input
                id="lead-edit-website"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                autoComplete="url"
              />
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={updateBusiness.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={updateBusiness.isPending || !business}>
              {updateBusiness.isPending ? 'Saving…' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
