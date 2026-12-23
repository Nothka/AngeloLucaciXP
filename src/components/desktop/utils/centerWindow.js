export const centerWindow = ({ width, height }) => ({
  x: Math.max(0, Math.round((window.innerWidth - width) / 2)),
  y: Math.max(0, Math.round((window.innerHeight - 30 - height) / 2)),
});
