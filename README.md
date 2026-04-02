# Caching Proxy CLI

Petit outil CLI qui lance un proxy HTTP avec cache de reponse.

Projet cible:
https://roadmap.sh/projects/caching-server

## Prerequis

- Node.js 18+

## Installation

Dans le dossier du projet:

```bash
npm install
```

Pour utiliser la commande `caching-proxy` globalement en local (sur ta machine):

```bash
npm link
```

## Lancer le proxy

```bash
caching-proxy --port 3000 --origin http://dummyjson.com
```

- `--port`: port local du proxy.
- `--origin`: serveur cible vers lequel les requetes sont transferees.

Exemple:

- Requete cliente: `http://localhost:3000/products`
- Requete origin: `http://dummyjson.com/products`

La reponse renvoie les headers origin + un header de cache:

- `X-Cache: MISS` si la reponse vient du serveur origin.
- `X-Cache: HIT` si la reponse vient du cache.

## Vider le cache

```bash
caching-proxy --clear-cache
```

Le cache est stocke sur disque dans `.cache/responses.json`.

## Notes de comportement

- Le cache est applique aux requetes `GET`.
- La cle de cache prend en compte methode, URL et body.
- Les reponses sont stockees avec status code, headers et body.
- En cas d'erreur vers l'origin, le proxy retourne `502 Bad Gateway`.