.pragma library

// Quick Add and the bar panels live in the same shell, but have separate
// sources. Publish only confirmed changes, without sharing event contents.
var widgets = []

function subscribe(widget) {
  widgets.push(widget)
}

function unsubscribe(widget) {
  widgets = widgets.filter(function(item) { return item !== widget })
}

function written(sourceId, days) {
  widgets.slice().forEach(function(widget) { widget.refreshDays(sourceId, days) })
}
