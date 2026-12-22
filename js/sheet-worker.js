import {assignArtwork} from './sheet-artwork.js';

self.onmessage=({data:{pixels,cells}})=>{
 const result=assignArtwork(pixels,cells);
 self.postMessage(result,[result.owner.buffer]);
};
