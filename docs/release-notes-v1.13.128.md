# ECAD Forge 1.13.128

Server files of a release can no longer be opened by their address.

## Deployment

- Four PHP files in `server/` and the stored `root.htaccess` answered below
  `/releases/<id>/`. The PHP files returned an empty page and the policy holds rewrite
  rules only, so nothing private was visible. They now answer 404 like the pages there.
- The addresses of the app, its pages, and its files stay the same.

See [deployment](deployment.md).

## Dependencies and scope

- The viewer itself is unchanged.
- App metadata and generated structured data advance to 1.13.128.
