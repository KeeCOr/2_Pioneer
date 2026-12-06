import {createResourceAudio} from './resourceAudio.mjs';
import trade from './assets/sfx/pioneer-trade-confirm-v1.wav';
import depart from './assets/sfx/pioneer-ship-depart-v1.wav';
import arrive from './assets/sfx/pioneer-ui-select-v1.wav';
export const pioneerAudio=createResourceAudio({trade,depart,arrive});
