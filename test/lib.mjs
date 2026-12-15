// Shared test helpers: ok() counts failures, done() prints the verdict and sets the exit code.
let fails = 0, passes = 0;
export function ok(c, msg) { if (c) passes++; else { fails++; console.log('FAIL ' + msg); } return c; }
export function note(msg) { console.log('     ' + msg); }
export function done(name) { console.log(`${name}: ${fails ? fails + ' FAILED, ' : ''}${passes} checks passed`); process.exit(fails ? 1 : 0); }
