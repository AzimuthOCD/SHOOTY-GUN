// Safari's page zoom (the aA menu, or Settings > Safari > Page Zoom) shrinks the page's
// CSS pixels, so a zoomed-in iPad looks like a phone to the layout and every button
// comes out huge. Measure the real screen against the page, shrink the overlays
// back down (see --ui-s in style.css), and choose the layout from the real size.

const root = document.documentElement;
const touch = window.matchMedia('(pointer: coarse)');

export function fitUi() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  let z = 1;
  // Only on touch devices: a desktop window is often smaller than the monitor on purpose.
  if (touch.matches && screen.width > 0 && screen.height > 0) {
    const long = Math.max(screen.width, screen.height);
    const short = Math.min(screen.width, screen.height);
    const land = w > h;
    // Both sides must agree, so split view (narrow but full height) isn't mistaken for zoom.
    // Toolbars make the height ratio read a little high, so take the smaller one.
    const zw = (land ? long : short) / w;
    const zh = (land ? short : long) / h;
    const found = Math.min(zw, zh);
    if (found > 1.25) z = Math.min(3, found);
  }
  root.style.setProperty('--ui-s', String(1 / z));
  const W = w * z;
  const H = h * z;
  root.classList.toggle('mq-h640', H <= 640);
  root.classList.toggle('mq-h500', H <= 500);
  root.classList.toggle('mq-w600', W <= 600);
  root.classList.toggle('mq-w380', W <= 380);
}

fitUi();
window.addEventListener('resize', fitUi);
window.addEventListener('orientationchange', () => setTimeout(fitUi, 100));
window.visualViewport?.addEventListener('resize', fitUi);
