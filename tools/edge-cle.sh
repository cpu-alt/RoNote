#!/usr/bin/env bash
# Pose la clé d'API d'Edge Add-ons dans les secrets GitHub, sans l'afficher : bash tools/edge-cle.sh, PUIS copier la clé.
# Attend qu'une clé arrive dans le presse-papiers : copier cette commande effaçait la clé copiée avant.
clip=${CLIP:-/dev/clipboard}
for _ in $(seq "${WAIT:-90}"); do
  k=$(tr -d '\r\n' < "$clip" 2>/dev/null)
  if [[ $k =~ ^[^[:space:]]{25,120}$ && $k != *://* ]]; then
    printf %s "$k" | gh secret set EDGE_API_KEY -R cpu-alt/RoNote && echo "Clé reçue et envoyée à GitHub." && exit 0
    exit 1
  fi
  sleep 1
done
echo "Aucune clé copiée : relance, puis clique sur l'icône de copie à côté de la clé."; exit 1
