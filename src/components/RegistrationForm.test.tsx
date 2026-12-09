import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import RegistrationForm from './RegistrationForm';
import { captureLead, submitLead } from '@/lib/crm';
vi.mock('@/lib/crm', () => ({ captureLead: vi.fn(), submitLead: vi.fn() }));
vi.mock('@/lib/pixel', () => ({ trackFormSubmitted: vi.fn() }));
beforeEach(() => { cleanup(); vi.clearAllMocks(); vi.mocked(captureLead).mockResolvedValue('receipt'); vi.mocked(submitLead).mockResolvedValue(); });
const mount = () => render(<MemoryRouter><RegistrationForm /></MemoryRouter>);
const fill = () => {
  fireEvent.change(screen.getByLabelText('Nombre'), { target: { value: 'QA' } });
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'qa@example.com' } });
  fireEvent.change(screen.getByLabelText('WhatsApp'), { target: { value: '91112345678' } });
  fireEvent.change(screen.getByLabelText(/Facturación aproximada/), { target: { value: 'Entre 30.000 y 50.000 USD al mes' } });
};
describe('single-screen registration', () => {
  it('shows every question once and does not capture before submission', () => {
    mount(); fill(); fireEvent.blur(screen.getByLabelText('Email'));
    expect(screen.getAllByLabelText('Email')).toHaveLength(1);
    expect(screen.getByLabelText(/Facturación aproximada/)).toBeVisible();
    expect(screen.queryByText(/Paso .* de 2/)).toBeNull();
    expect(screen.queryByRole('checkbox')).toBeNull();
    expect(captureLead).not.toHaveBeenCalled();
  });
  it('waits for capture before final submission and prevents duplicate submissions', async () => {
    let resolve!: (token: string) => void;
    vi.mocked(captureLead).mockReturnValue(new Promise(r => { resolve = r; }));
    mount(); fill();
    fireEvent.blur(screen.getByLabelText('Email'));
    fireEvent.submit(screen.getByRole('button', { name: /Confirmar/ }).closest('form')!);
    fireEvent.submit(screen.getByRole('button', { name: /Guardando/ }).closest('form')!);
    expect(captureLead).toHaveBeenCalledTimes(1);
    expect(submitLead).not.toHaveBeenCalled();
    resolve('receipt');
    await waitFor(() => expect(submitLead).toHaveBeenCalledWith(expect.objectContaining({ email: 'qa@example.com', revenue: 'Entre 30.000 y 50.000 USD al mes' }), 'receipt'));
  });
  it('allows correcting an email without reusing the previous identity token', async () => {
    vi.mocked(submitLead).mockRejectedValueOnce(new Error('Retry'));
    mount(); fill();
    fireEvent.submit(screen.getByRole('button', { name: /Confirmar/ }).closest('form')!);
    await screen.findByRole('alert');
    await waitFor(() => expect(captureLead).toHaveBeenCalledTimes(1));
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'corrected@example.com' } });
    fireEvent.submit(screen.getByRole('button', { name: /Confirmar/ }).closest('form')!);
    await waitFor(() => expect(captureLead).toHaveBeenCalledTimes(2));
    const calls = vi.mocked(captureLead).mock.calls;
    expect(calls[0][1]).not.toBe(calls[1][1]);
    expect(calls[1][0].email).toBe('corrected@example.com');
  });
});

const CurrentPath = () => <output data-testid="path">{useLocation().pathname}</output>;
describe('thank-you navigation from every landing', () => {
  it.each(['/', '/1', '/2', '/3'].flatMap(path => [
    [path, 'Entre 30.000 y 50.000 USD al mes', '/gracias'],
    [path, 'Entre 10.000 y 30.000 USD al mes', '/gracias-nc'],
  ]))('%s with %s navigates to %s', async (path, revenue, target) => {
    render(<MemoryRouter initialEntries={[path]}><RegistrationForm /><CurrentPath /></MemoryRouter>);
    fill();
    fireEvent.change(screen.getByLabelText(/Facturación aproximada/), {target:{value:revenue}});
    fireEvent.submit(screen.getByRole('button', {name:/Confirmar/}).closest('form')!);
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent(target));
  });
  it('stays on the form on conflict and lets the visitor correct the phone and finish', async () => {
    vi.mocked(submitLead).mockRejectedValueOnce(new Error('Ese WhatsApp ya está asociado a otro contacto.'));
    render(<MemoryRouter initialEntries={['/2']}><RegistrationForm /><CurrentPath /></MemoryRouter>);
    fill();
    fireEvent.submit(screen.getByRole('button', {name:/Confirmar/}).closest('form')!);
    expect(await screen.findByRole('alert')).toHaveTextContent('otro contacto');
    expect(screen.getByTestId('path')).toHaveTextContent('/2');
    fireEvent.change(screen.getByLabelText('WhatsApp'), {target:{value:'91187654321'}});
    fireEvent.submit(screen.getByRole('button', {name:/Confirmar/}).closest('form')!);
    await waitFor(() => expect(screen.getByTestId('path')).toHaveTextContent('/gracias'));
  });
});
