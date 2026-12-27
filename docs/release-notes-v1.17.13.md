# ECAD Forge 1.17.13

The local server says when it cannot start. The website does not change.

## Local server

- On a port in use, `npm start` printed `Server listening on http://localhost:3000` and ended without an
  error. Now it prints the reason, such as `listen EADDRINUSE`, and ends with exit code 1.
- With `PORT=0` the system picks a free port, and the server prints its address with this port.
- `ECAD_FORGE_HOST` limits the server to one address, for instance `127.0.0.1`. Without it the server
  answers on all addresses of the computer, as before.

## Tests

- Tests with a server failed now and then with `fetch failed`. They looked up a port that was free on
  127.0.0.1 and then started the server for all addresses of the computer. On macOS, a connection of
  another program can hold the same port on a second address, such as that of a VPN. The server could
  not start then, but claimed that it did, and the request found nobody.
- The server of a test now listens on 127.0.0.1 only and takes a port that the system picks in that
  moment. A failed request names its cause and the output of the server.
- A server of a test may take a minute to start. The former limit of five seconds failed servers without
  a fault while the computer was busy with other test runs.
- The test of the deployed 3D controls and model loaders passes under Node.js 20.17 as well. This version
  read the scripts of the release as CommonJS, while browsers read them as modules.

## Dependencies and scope

- No library changes.
- App metadata and generated structured data advance to 1.17.13.
