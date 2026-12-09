import {webinarQueue,createDiscordQueueProcessor,discordQueueRetry} from '../server/webinar-queue.js';
export const config={maxDuration:60};
export default webinarQueue.handleNodeCallback(createDiscordQueueProcessor(),{
  visibilityTimeoutSeconds:180,
  retry:discordQueueRetry,
});
