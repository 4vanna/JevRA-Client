export const isElectron = () => typeof navigator !== 'undefined' && /\bElectron\//.test(navigator.userAgent)
