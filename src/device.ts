// What the device is, read once at load (S02: moved out of src/view/input.ts so the flow layer can ask
// without importing the view).

/** A mouse (and so most likely a keyboard) is the main pointer: a desktop, not a phone or tablet. */
export const DESKTOP = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
