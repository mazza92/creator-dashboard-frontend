/** Deep links that are a request for Polly (emails, buttons). The layout opens the side chat when one is present;
 * Polly removes her params once handled, keeping the page's own (Brands' ?brand=, Tracker's ?brand=, ...).
 * ?upgrade= stays a page-level deep link unless it came through Polly's old URL (then ?polly=1 is set). */
export const POLLY_LINK_PARAMS = ['polly', 'chip', 'autopilot'];
const CLEARED = ['polly', 'chip', 'autopilot', 'brand_id', 'brand_name', 'task_id', 'angle', 'upgrade', 'ref'];

export function withoutPollyParams(pathname, search) {
  const q = new URLSearchParams(search || '');
  CLEARED.forEach((k) => q.delete(k));
  const rest = q.toString();
  return `${pathname}${rest ? `?${rest}` : ''}`;
}
