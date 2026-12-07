import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { render, screen, fireEvent } from '@testing-library/react';
import CreatorRequests from './CreatorRequests';
import { getCreatorRequests } from './workspaceApi';

jest.mock('./workspaceApi', () => ({ getCreatorRequests: jest.fn() }));

const row = { id: 1, username: 'mazza', first_name: 'Mahery', collab_type: 'paid', status: 'sent',
  delivered_at: new Date().toISOString(), created_at: new Date().toISOString() };

test('after the confirm link: a sent banner and the list of requests', async () => {
  getCreatorRequests.mockResolvedValue([row]);
  render(<MemoryRouter initialEntries={['/brand/workspace?request=sent']}><CreatorRequests email="sarah@glossier.com" /></MemoryRouter>);
  expect(await screen.findByRole('status')).toHaveTextContent('Request sent to @mazza. They reply straight to sarah@glossier.com');
  expect(screen.getByText('Your creator requests')).toBeInTheDocument();
  expect(screen.getByText(/Paid UGC · sent just now/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Dismiss' }));
  expect(screen.queryByRole('status')).toBeNull();
});

test('nothing at all for a brand without requests', async () => {
  getCreatorRequests.mockResolvedValue([]);
  const { container } = render(<MemoryRouter initialEntries={['/brand/workspace']}><CreatorRequests email="x@y.com" /></MemoryRouter>);
  await new Promise((r) => setTimeout(r, 0));
  expect(container).toBeEmptyDOMElement();
});
