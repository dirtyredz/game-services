# Architecture

Each game owns its screens. One Android `SharingSession` publishes `FamilyState` across
windows. The host supplies `FamilyStorage` and a Worker origin. The default adapter
uses device preferences and separate SQLite caches. Switching closes the old scope
and drains work before opening another database.

The client registers via `/v1/devices` on demand. Family operations use `/v2`. Refresh
verifies membership and terms, reconciles pending scores and pictures, and confirms
the union of earned scores and unplayed roster names. See [Android adoption](ADOPTION.md).
Worker import and live cutover are separate S1 work.
