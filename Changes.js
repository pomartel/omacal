.pragma library

// Bar entries do not always have shell.serviceFor(). Connect the shell's
// single Service to its views in either load order, including hot reloads.
var current = null
var views = []

function publish(service) {
  current = service
  views.forEach(function(view) { view.calendarService = service })
}

function withdraw(service) {
  if (current === service) publish(null)
}

function subscribe(view) {
  views.push(view)
  view.calendarService = current
}

function unsubscribe(view) {
  views = views.filter(function(item) { return item !== view })
}

function bars() {
  return views.filter(function(view) { return view && "panelScreenName" in view })
}
