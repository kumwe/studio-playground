import {appendFileSync} from 'node:fs';
import {currentRelease} from './release.mjs';
const {primary, latest}=currentRelease();
let live;
try {
 const response=await fetch('https://studio.kumwe.net/release.json',{cache:'no-store',signal:AbortSignal.timeout(10000)});
 if(response.ok) live=await response.json();
} catch {
 console.warn('No published version record. Build the verified public release.');
}
const changed=live?.version!==primary.version || live?.latest!==latest.version;
console.log('Studio', primary.version, latest.version, changed?'needs deployment':'already deployed');
if(process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT,'changed='+changed+'\n');
