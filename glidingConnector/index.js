/**
 * The connector between your app and GlidingApp. Do not change this folder, it is replaced when the API changes.
 *
 * How it talks (you do not need this to build an app, it shows the technical side):
 *   1. The app posts { type: 'ready' } to the window that shows it.
 *   2. GlidingApp answers once with { type: 'init', ... } and a MessagePort.
 *   3. Everything else goes over that port:
 *        app -> GlidingApp  { id, method, params }, { type: 'subscribe', event }
 *        GlidingApp -> app  { id, result } or { id, error: { code, message } }, and { event, data }
 */

const READY_TIMEOUT = 8000
const REQUEST_TIMEOUT = 20000
const MAX_PAGES = 100
const MAX_TRAFFIC = 500

export class GlidingError extends Error {
  constructor ({ code, message }) {
    super(message)
    this.name = 'GlidingError'
    this.code = code
  }
}

// the raw messages, so you can see what goes over the wire
const traffic = []
const trafficListeners = new Set()

function log (direction, message) {
  traffic.push({ id: traffic.length ? traffic[traffic.length - 1].id + 1 : 1, at: new Date(), direction, message })
  if (traffic.length > MAX_TRAFFIC) traffic.shift()
  console.log(`[app] ${direction === 'out' ? '->' : '<-'}`, message)
  trafficListeners.forEach((listener) => listener())
}

function createApp (init, port) {
  const pending = new Map()
  const listeners = new Map()
  let counter = 0

  const send = (message) => {
    log('out', message)
    port.postMessage(message)
  }

  port.onmessage = ({ data }) => {
    log('in', data)
    if (data?.id !== undefined) {
      const call = pending.get(data.id)
      if (!call) return
      pending.delete(data.id)
      clearTimeout(call.timer)
      if (data.error) {
        console.warn(`[app] ${call.method} failed: ${data.error.code}`, data.error)
        call.reject(new GlidingError(data.error))
      } else {
        console.log(`[app] ${call.method} ok`, data.result)
        call.resolve(data.result)
      }
    } else if (data?.event) {
      ;(listeners.get(data.event) || []).forEach((handler) => {
        try {
          handler(data.data)
        } catch (err) {
          console.error(`Handler of ${data.event} failed`, err)
        }
      })
    }
  }

  /** One request. Resolves with the result or rejects with a GlidingError { code, message }. */
  function request (method, params = {}) {
    return new Promise((resolve, reject) => {
      const id = ++counter
      const timer = setTimeout(() => {
        pending.delete(id)
        console.warn(`[app] ${method} failed: timeout`)
        reject(new GlidingError({ code: 'timeout', message: `No answer to ${method} within ${REQUEST_TIMEOUT / 1000} seconds.` }))
      }, REQUEST_TIMEOUT)
      pending.set(id, { method, resolve, reject, timer })
      send({ id, method, params })
    })
  }

  /** Follows `next` until the last page and returns all `results`. */
  async function requestAll (method, params = {}) {
    const results = []
    let cursor
    for (let page = 0; page < MAX_PAGES; page++) {
      const answer = await request(method, cursor ? { ...params, cursor } : params)
      results.push(...(answer.results || []))
      cursor = answer.next
      if (!cursor) return results
    }
    throw new GlidingError({ code: 'too_many_pages', message: `More than ${MAX_PAGES} pages, narrow the filter.` })
  }

  /** Live events only arrive while the app is open. Returns the function that stops listening. */
  function subscribe (event, handler) {
    const handlers = listeners.get(event) || new Set()
    if (!handlers.size) send({ type: 'subscribe', event })
    handlers.add(handler)
    listeners.set(event, handlers)
    return () => {
      handlers.delete(handler)
      if (!handlers.size) send({ type: 'unsubscribe', event })
    }
  }

  function close () {
    pending.forEach((call) => {
      clearTimeout(call.timer)
      call.reject(new GlidingError({ code: 'closed', message: 'The connection was closed.' }))
    })
    pending.clear()
    port.close()
  }

  return { init, request, requestAll, subscribe, close }
}

let connection = null

/** Connects once, later calls give the same app. Rejects with `not_framed` outside GlidingApp. */
function connect () {
  if (connection) return connection
  connection = new Promise((resolve, reject) => {
    if (window.parent === window) {
      reject(new GlidingError({ code: 'not_framed', message: 'This page is not shown inside GlidingApp.' }))
      return
    }

    const timer = setTimeout(() => {
      window.removeEventListener('message', onMessage)
      reject(new GlidingError({ code: 'host_not_responding', message: 'GlidingApp did not answer. Is the app installed and switched on?' }))
    }, READY_TIMEOUT)

    function onMessage (event) {
      // only the window that shows us, and only the one init message that carries the port
      if (event.source !== window.parent || event.data?.type !== 'init' || !event.ports[0]) return
      clearTimeout(timer)
      window.removeEventListener('message', onMessage)
      log('in', event.data)
      resolve(createApp(event.data, event.ports[0]))
    }

    window.addEventListener('message', onMessage)
    const ready = { type: 'ready' }
    log('out', ready)
    // the address of GlidingApp is not known here, and this message holds nothing secret
    window.parent.postMessage(ready, '*')
  })
  return connection
}

export const gliding = {
  connect,
  /** The raw messages so far. */
  traffic: () => traffic.slice(),
  /** Called after every message; returns the function that stops it. */
  onTraffic (listener) {
    trafficListeners.add(listener)
    return () => trafficListeners.delete(listener)
  }
}
