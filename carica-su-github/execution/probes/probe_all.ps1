# Fase L — Handshake minimale con ogni servizio esterno.
# Uso:  powershell -ExecutionPolicy Bypass -File execution\probes\probe_all.ps1
# Esito: una riga per servizio (GREEN / RED / SKIP) + exit code 1 se almeno un RED/SKIP.

$ErrorActionPreference = 'Stop'
$UA = 'SiciliaGuidaPWA/0.1 (open-source tourism guide)'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')

# --- carica .env (se presente) ---
$envVars = @{}
$envFile = Join-Path $root '.env'
if (Test-Path $envFile) {
  Get-Content $envFile | Where-Object { $_ -match '^\s*([A-Z_]+)\s*=\s*(.*)$' } | ForEach-Object {
    $envVars[$Matches[1]] = $Matches[2].Trim()
  }
}

$results = @()
function Add-Result($name, $status, $detail) {
  $script:results += [pscustomobject]@{ Service = $name; Status = $status; Detail = $detail }
}

# 1. Overpass API — conta ristoranti a Palermo centro (query minima)
#    Le istanze pubbliche vanno spesso in 502/504/429 → si provano in ordine (lezione 2026-12-07).
$overpassEndpoints = @(
  'https://overpass-api.de/api/interpreter',
  'https://overpass.private.coffee/api/interpreter',
  'https://maps.mail.ru/osm/tools/overpass/api/interpreter'
)
$q = '[out:json][timeout:25];node["amenity"="restaurant"](38.10,13.34,38.13,13.38);out count;'
$errs = @(); $ok = $false
foreach ($ep in $overpassEndpoints) {
  try {
    $r = Invoke-RestMethod -Uri $ep -Method Post -Body @{ data = $q } -UserAgent $UA -TimeoutSec 60
    $n = $r.elements[0].tags.nodes
    if ([int]$n -gt 0) { Add-Result 'Overpass (OSM)' 'GREEN' "$n ristoranti a Palermo centro via $(([uri]$ep).Host)"; $ok = $true; break }
    $errs += "$(([uri]$ep).Host): vuoto"
  } catch { $errs += "$(([uri]$ep).Host): $($_.Exception.Message)" }
}
if (-not $ok) { Add-Result 'Overpass (OSM)' 'RED' ($errs -join ' | ') }

# 2. Wikidata SPARQL — conta luoghi con coordinate nella Regione Siciliana (Q1460)
try {
  #    P279* (sottoclassi) causa 504; Q570116 diretto quasi vuoto (=1). Query affidabile:
  #    elementi georeferenziati in Sicilia con voce su it.wikipedia, esclusi i comuni (lezione 2026-12-07).
  $sparql = 'SELECT (COUNT(DISTINCT ?i) AS ?c) WHERE { ?i wdt:P131+ wd:Q1460; wdt:P625 ?coord . ?a schema:about ?i; schema:isPartOf <https://it.wikipedia.org/> . FILTER NOT EXISTS { ?i wdt:P31 wd:Q747074 } }'
  $url = 'https://query.wikidata.org/sparql?format=json&query=' + [uri]::EscapeDataString($sparql)
  $r = Invoke-RestMethod -Uri $url -UserAgent $UA -TimeoutSec 90
  $c = $r.results.bindings[0].c.value
  if ([int]$c -gt 0) { Add-Result 'Wikidata SPARQL' 'GREEN' "$c luoghi georeferenziati in Sicilia con voce it.wikipedia" }
  else { Add-Result 'Wikidata SPARQL' 'RED' 'conteggio 0' }
} catch { Add-Result 'Wikidata SPARQL' 'RED' $_.Exception.Message }

# 3. Geofabrik — estratto OSM "isole" (Sicilia+Sardegna), solo HEAD
try {
  $r = Invoke-WebRequest -Uri 'https://download.geofabrik.de/europe/italy/isole-latest.osm.pbf' -Method Head `
        -UseBasicParsing -UserAgent $UA -TimeoutSec 30
  $mb = [math]::Round([int64]$r.Headers['Content-Length'] / 1MB, 1)
  Add-Result 'Geofabrik extract' 'GREEN' "isole-latest.osm.pbf = $mb MB, Last-Modified $($r.Headers['Last-Modified'])"
} catch { Add-Result 'Geofabrik extract' 'RED' $_.Exception.Message }

# 4. Tile OSM per Leaflet — una tile
try {
  $r = Invoke-WebRequest -Uri 'https://tile.openstreetmap.org/7/68/50.png' -UseBasicParsing -UserAgent $UA -TimeoutSec 30
  Add-Result 'OSM tiles (mappa)' 'GREEN' "HTTP $($r.StatusCode), $($r.Headers['Content-Type'])"
} catch { Add-Result 'OSM tiles (mappa)' 'RED' $_.Exception.Message }

# 5. Ticketmaster Discovery API — eventi in Sicilia (raggio 200 km dal centro isola)
if (-not $envVars['TICKETMASTER_API_KEY']) {
  Add-Result 'Ticketmaster' 'SKIP' 'TICKETMASTER_API_KEY mancante in .env'
} else {
  try {
    $url = 'https://app.ticketmaster.com/discovery/v2/events.json?countryCode=IT&latlong=37.6,14.0&radius=200&unit=km&size=5&apikey=' + $envVars['TICKETMASTER_API_KEY']
    $r = Invoke-RestMethod -Uri $url -UserAgent $UA -TimeoutSec 30
    $tot = $r.page.totalElements
    Add-Result 'Ticketmaster' 'GREEN' "$tot eventi in Sicilia (raggio 200 km)"
  } catch { Add-Result 'Ticketmaster' 'RED' $_.Exception.Message }
}

# 6. eventiesagre.it via maviapi — 1 chiamata (5 crediti)
if (-not $envVars['MAVIAPI_KEY']) {
  Add-Result 'eventiesagre (maviapi)' 'SKIP' 'MAVIAPI_KEY mancante in .env'
} else {
  try {
    $r = Invoke-RestMethod -Uri 'https://api.maviapi.com/v1/sites/eventiesagre/events?region=Sicilia&days=30&page=1' `
          -Headers @{ Authorization = 'Bearer ' + $envVars['MAVIAPI_KEY'] } -UserAgent $UA -TimeoutSec 60
    Add-Result 'eventiesagre (maviapi)' 'GREEN' "$($r.total) eventi in Sicilia nei prossimi 30 giorni"
  } catch { Add-Result 'eventiesagre (maviapi)' 'RED' $_.Exception.Message }
}

# 7. Visit Sicily (Regione Siciliana) — API pubblica WordPress, senza chiave
try {
  $r = Invoke-WebRequest -Uri 'https://www.visitsicily.info/wp-json/wp/v2/evento-new?per_page=1&_fields=id' -UseBasicParsing -UserAgent $UA -TimeoutSec 30
  Add-Result 'Visit Sicily (eventi)' 'GREEN' "$($r.Headers['X-WP-Total']) eventi in archivio"
} catch { Add-Result 'Visit Sicily (eventi)' 'RED' $_.Exception.Message }

$results | Format-Table -AutoSize | Out-String -Width 220
if ($results.Status -contains 'RED' -or $results.Status -contains 'SKIP') { exit 1 } else { exit 0 }
