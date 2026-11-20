// Stands in for a Proctorio lockdown build in Harold's end-to-end suite. The
// tests call sendToHarold from this worker. e2e/Harness.js gives each copy of
// the stub a key generated for that run, so its ID exists only in test builds.
/**
 * @description Sends one message to Harold and reports what came back.
 *
 * @param {string} haroldId - Harold's extension ID.
 * @param {(Object|Array|string)} message - The message, well formed or not.
 * @return {Promise<Object>} - { response } on delivery (undefined when Harold
 * does not answer), { error } when Chrome cannot deliver it.
 */
self.sendToHarold = async function(haroldId, message)
{
	try
	{
		return { response: await chrome.runtime.sendMessage(haroldId, message) };
	}
	catch (err)
	{
		return { error: err.message };
	}
};
