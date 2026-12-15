import { useState, type FormEvent } from 'react';
import Modal from '@/components/Modal';
import { Button, Input, Textarea } from '@/components/ui';
import { api } from '@/lib/api';
import { apiError, TagInput, type CustomerRow } from './customerShared';

/** Add a customer by hand, or edit an existing one's contact details. */
export default function CustomerFormModal({
  customer,
  tagSuggestions = [],
  onClose,
  onSaved,
}: {
  customer?: CustomerRow;
  tagSuggestions?: string[];
  onClose: () => void;
  onSaved: (c: CustomerRow) => void;
}) {
  const editing = !!customer;
  const [name, setName] = useState(customer?.name ?? '');
  const [phone, setPhone] = useState(customer?.phone ?? '');
  const [email, setEmail] = useState(customer?.email ?? '');
  const [address, setAddress] = useState(customer?.address ?? '');
  const [tags, setTags] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const phoneLocked = editing && customer.ordersCount > 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const body = editing ? { name, email, address, ...(phoneLocked ? {} : { phone }) } : { name, phone, email, address, tags, note };
      const res = editing ? await api.put(`/customers/${customer.id}`, body) : await api.post('/customers', body);
      onSaved(res.data.customer);
    } catch (err) {
      setError(apiError(err, 'Could not save the customer'));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal title={editing ? 'Edit customer' : 'Add customer'} onClose={onClose} size="md">
      <form onSubmit={submit} className="space-y-4 overflow-y-auto">
        <div>
          <label htmlFor="cf-name" className="mb-1.5 block text-sm font-medium text-ink">Name</label>
          <Input id="cf-name" value={name} onChange={(e) => setName(e.target.value)} autoFocus required />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="cf-phone" className="mb-1.5 block text-sm font-medium text-ink">Phone</label>
            <Input id="cf-phone" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="01XXXXXXXXX" inputMode="tel" disabled={phoneLocked} />
            {phoneLocked ? <p className="mt-1 text-xs text-ink-tertiary">Orders are matched by phone, so it can’t change.</p> : null}
          </div>
          <div>
            <label htmlFor="cf-email" className="mb-1.5 block text-sm font-medium text-ink">Email <span className="font-normal text-ink-tertiary">(optional)</span></label>
            <Input id="cf-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
        </div>
        <div>
          <label htmlFor="cf-address" className="mb-1.5 block text-sm font-medium text-ink">Address</label>
          <Textarea id="cf-address" rows={2} value={address} onChange={(e) => setAddress(e.target.value)} placeholder="House, road, area, district" />
        </div>
        {!editing ? (
          <>
            <div>
              <p className="mb-1.5 text-sm font-medium text-ink">Tags</p>
              <TagInput value={tags} onChange={setTags} suggestions={tagSuggestions} placeholder="e.g. VIP, Wholesale" />
            </div>
            <div>
              <label htmlFor="cf-note" className="mb-1.5 block text-sm font-medium text-ink">Note</label>
              <Textarea id="cf-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
            </div>
          </>
        ) : null}
        {error ? <p className="text-sm text-danger">{error}</p> : null}
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" onClick={onClose}>Cancel</Button>
          <Button type="submit" variant="primary" disabled={saving || !name.trim()}>
            {saving ? 'Saving…' : editing ? 'Save' : 'Add customer'}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
