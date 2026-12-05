// Registers the two UI Ball LDRS loaders used by AEI (https://uiball.com/ldrs/, package "ldrs" 1.1.9, MIT licence,
// see LICENSE in this folder). Only the files these two loaders need are kept here, so no CDN is needed for them.
//   <l-ring-2>      spinner (buttons, page and chart loading)
//   <l-line-wobble> thin bar at the top of the window while the next page is opening
import ring2 from './elements/ring2.js';
import lineWobble from './elements/lineWobble.js';

ring2.register();
lineWobble.register();
