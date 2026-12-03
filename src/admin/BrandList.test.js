import React from 'react';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import api from '../config/api';
import BrandList, { listParams } from './BrandList';
import { editPayload } from './BrandControlRoom';

jest.mock('../config/api', () => ({ get: jest.fn(), post: jest.fn(), delete: jest.fn(), patch: jest.fn() }));
jest.mock('./BrandAdmin', () => () => null);

test('listParams sends only the filters in use', () => {
  expect(listParams({ q: 'glow', status: '', level: 'pitchable', sort: 'replies' }, 2))
    .toEqual({ page: 2, per: 50, sort: 'replies', q: 'glow', level: 'pitchable' });
});

test('editPayload sends only changed fields, trimmed', () => {
  const brand = { brand_name: 'Glow', website: 'https://glow.co', contact_email: 'support@glow.co', category: 'skincare' };
  expect(editPayload(brand, { name: 'Glow', website: 'https://glow.co', category: 'skincare',
    contact_email: ' creators@glow.co ', description: '' })).toEqual({ contact_email: 'creators@glow.co' });
});

test('list shows a brand with what it misses, and a click opens it', async () => {
  api.get.mockResolvedValue({ data: { total: 1, items: [{ id: 9, brand_name: 'Dndgel', website: 'https://dndgel.com',
    level: 'directory', reasons: ['no contact email'], source: 'meta_ads_library', status: 'draft', pitches: 0,
    replies: 0, missing: ['contact'] }] } });
  const open = jest.fn();
  render(<BrandList open={open} refreshKey={0} onSpreadsheet={jest.fn()} />);
  await waitFor(() => expect(screen.getByText('Dndgel')).toBeInTheDocument());
  expect(screen.getByText('No contact')).toBeInTheDocument();
  expect(screen.getByText('no contact email')).toBeInTheDocument();
  fireEvent.click(screen.getByText('Dndgel'));
  expect(open).toHaveBeenCalledWith(9);
});
