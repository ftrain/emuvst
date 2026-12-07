# MTS-ESP client

ODDSound's MTS-ESP client library (`Client/libMTSClient.cpp` and `.h`), from
https://github.com/ODDSound/MTS-ESP at commit f214739b8832e7f297cb9970d0c0efbf783f1462 (2026-02-04), unchanged.

Licence: 0BSD (see LICENSE): use, copy, modify and distribute for any purpose, compatible with this project's GPLv3.

It loads ODDSound's `libMTS` at run time from its install path (`/Library/Application Support/MTS-ESP/libMTS.dylib` on
a Mac) only if the user has installed MTS-ESP; without it every call answers equal temperament. The plugin uses it
(src/stellate88/Plugin.cpp); the engine and the browser build do not.
