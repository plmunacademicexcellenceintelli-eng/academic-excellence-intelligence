// Registers the UI Ball LDRS loader used by AEI (https://uiball.com/ldrs/, package "ldrs" 1.1.9, MIT licence,
// see LICENSE in this folder). Only the files this loader needs are kept here, so no CDN is needed for it.
//   <l-ring-2>       spinner: busy buttons and loading charts
//   <l-line-wobble>  thin gold bar at the top while another page (module) is opening
import ring2 from './elements/ring2.js';
import lineWobble from './elements/lineWobble.js';

ring2.register();
lineWobble.register();
