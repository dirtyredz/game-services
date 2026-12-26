# Architecture

Each game owns its screens. The Android library exposes only
`com.dirtyredz.gameservices.GameServicesConfig`, which holds the game's ID. It performs no I/O.

The Worker returns HTTP 404 for every request. S1 brings the API and D1 migrations after
Star Sling's release 1 cutover. S2 brings age, name and family logic into the library.
