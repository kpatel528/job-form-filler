// Timers for queue.js: a hidden tab has its own timers slowed down, a worker does not.
onmessage = (e) => setTimeout(() => postMessage(e.data[0]), e.data[1]);
