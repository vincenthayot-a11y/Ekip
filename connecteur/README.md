# Connecteur Ekip pour Claude

Petit serveur MCP (sans dépendance) entre Claude et les données d'Ekip.
Il passe par le script Google d'Ekip et exige sa version protégée
(`google-apps-script.gs`) : sans elle, il lit mais n'enregistre rien.

## Accès
Chaque personne a sa propre adresse `https://<hôte>/mcp/<clé>`. L'adresse vaut
mot de passe. Les restrictions sont appliquées ici, pas par Claude.

| Accès | Lecture | Modification |
|---|---|---|
| `CLE_VINCENT` | tout | caisse, heures, absences |
| `CLE_DOROTHEE` | tout sauf rémunérations | caisse, heures, absences |

## Variables d'environnement
- `EKIP_GAS_URL` : adresse du script Google (Ekip > Paramètres)
- `CLE_VINCENT`, `CLE_DOROTHEE` : clés d'au moins 32 caractères.
  Changer une clé coupe l'accès correspondant.

## Enregistrement en deux temps
Un premier appel renvoie un aperçu et un `code`, sans rien écrire. Le second,
avec ce code, enregistre. Si les données du jour ont changé entre les deux,
le code n'est plus valable et il faut refaire l'aperçu.
