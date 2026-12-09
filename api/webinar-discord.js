import {createNativeHandler} from '../server/webinar-native-http.js';
export const config={maxDuration:60};
export default createNativeHandler('discord');
