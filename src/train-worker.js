importScripts('kws.js');
onmessage = async e => {
  try {
    const net = await KWS.train({ ...e.data, onProgress: p => postMessage({ progress: p }) });
    postMessage({ net: net.toJSON() });
  } catch (err) { postMessage({ error: err.message }); }
};
