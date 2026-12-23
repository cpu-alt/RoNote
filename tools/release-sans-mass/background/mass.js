/**
 * Paquet de release construit sans Mass send (tools/build.py, RONOTE_SANS_MASS=1) : ce fichier remplace
 * src/background/mass.js. Mêmes noms exportés, plus rien derrière : aucune alarme, aucun envoi, aucun scénario.
 */
export const ALARM = 'ronote:mass';
const off = async () => ({ error: 'unavailable' });
export const massTick = async () => {};
export const massWatch = async () => {};
export const rearmJobs = async () => {};
export const startJob = off;
export const controlJob = async () => null;
export const updateJob = async () => ({ error: 'gone' });
export const previewFlow = off;
export const getJob = async () => null;
export const listFlows = async () => [];
export const saveFlow = async () => null;
export const deleteFlow = async () => {};
export const needsElite = () => false;
export const getJobs = async () => [null, null];
export const alarmSlot = () => -1;
export const twoStepWaiting = async () => null;
export const twoStepDone = async () => null;
