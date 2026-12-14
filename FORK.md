# Particularités du fork OmaCal

Base intégrée : [crmne/omarchy-calendar](https://github.com/crmne/omarchy-calendar),
révision `95ee533b28bb9e273185dfc5b3bcdb92df25d01f` (1.2.1).
Le [README](README.md) reprend sa documentation, sans maintenir une seconde copie.
Cette fiche prévaut pour les différences ci-dessous.

## Installation et connexion

Le dépôt est `https://github.com/pomartel/omacal.git`, branche `google-calendar`,
et l’identifiant installé reste `pomartel.omacal`.
Les données HEY sont filtrées avant leur stockage temporaire et avant leur
transmission au shell. Les liens affichent leur domaine et les rappels utilisent
un répertoire privé ainsi que du texte échappé.
Hors ligne, les noms des calendriers Google restent visibles depuis le cache,
mais leurs événements ne peuvent pas être modifiés avant la reconnexion.
Installez `googleworkspace-cli`, puis connectez le compte avec
`gws auth login -s calendar`, ou avec le bouton **Se connecter à Google** que
le panneau affiche quand la connexion manque ou a expiré. Dans les réglages du plugin, indiquez ce même
compte dans `googleAccount`.

Google est activé par défaut ; HEY, les flux et les suggestions de lieux sont
désactivés jusqu’à leur activation explicite. L’horloge utilise `fr_CA`.
Les réglages binaires acceptent aussi le texte transmis par `omarchy bar set`.
Par exemple, `omarchy bar set pomartel.omacal notifications false` désactive
les notifications.
Les identifiants IPC du README deviennent `pomartel.omacal` dans ce fork :

```sh
omarchy-shell pomartel.omacal toggle
omarchy-shell pomartel.omacal newEvent
omarchy-shell pomartel.omacal settings
omarchy-shell pomartel.omacal refresh
```

Le backend upstream réutilise l’authentification de `gws`, puis appelle Google
Calendar directement en HTTPS. Le compte configuré est vérifié avant les
lectures et écritures. Aucun secret n’est enregistré dans le cache.

## Comportements conservés

- Anniversaires Google (`eventType: birthday`) en rose cerisier `#D81B60`,
  texte blanc et préfixe 🎁. Les titres dans Google restent inchangés.
- Événements refusés masqués dans toutes les vues, y compris hors ligne.
- Le panneau s’ouvre sur la grille du mois, avec la même marge en haut et en bas.
  Un double-clic sur le nom du mois ouvre les réglages de la barre de vie.
- Interface française et dates saisies en français ou en anglais.
- Champs Qt natifs : accents, touches mortes, Compose, sélection et annulation.
  La restriction upstream de lecture du presse-papiers ne s’applique donc pas.
- Ouverture du panneau sur l’écran actif ; ajout rapide avec `Alt+Shift+Space`.
- Flèches ou `H J K L` pour choisir le jour, `Ctrl` + flèches pour changer de
  mois, `E` ou `1` à `9` pour modifier un événement et `?` pour l’aide complète.
- Anciens identifiants de calendriers Google reconnus après la migration.
- Cache hors ligne dans `$XDG_CACHE_HOME/omacal` (sinon `~/.cache/omacal`),
  séparé par compte et fuseau : 32 semaines, 4 Mio, 30 jours au maximum.
  Chaque écriture réussie invalide les semaines ; une lecture commencée avant
  cette invalidation ne peut pas les réintroduire. Actualisation par défaut
  toutes les cinq minutes, avec conservation des données en cas de panne.
- Dès la connexion, la barre lit la semaine courante et la suivante. Le mois
  affiché s’ajoute pendant que le panneau est ouvert. Les périodes disjointes
  sont téléchargées séparément. Une actualisation Google lit la liste des
  calendriers une seule fois et enregistre la liste et les événements ensemble.
- Une écriture confirmée, y compris par l’ajout rapide, déclenche une relecture
  des semaines touchées dans les barres. Les réponses antérieures à cette
  écriture sont ignorées. Le calendrier principal peut être décoché sans
  empêcher la vérification du compte.

## Plusieurs écrans

Omarchy charge une seule instance de `Service.qml` par session. Les barres et
l’ajout rapide partagent les sources, le cache, les rappels et le verrou
d’écriture. Chaque panneau garde son mois, sa sélection et son formulaire.
Le service combine les semaines demandées par les panneaux ouverts et ne
retire une semaine que lorsque plus aucun panneau ni rappel ne la demande.
Les commandes IPC ciblent le panneau ouvert, puis l’écran actif.

## Rappels

Une minuterie à déclenchement unique vise le prochain rappel. Elle s’arrête
quand il n’y a plus de rappel à venir ou que les notifications sont désactivées.
Au premier changement de minute après une veille ou une correction d’horloge,
le service recalcule les échéances si l’heure et le temps écoulé divergent.
Il ignore les rappels vieux de plus de dix minutes et ceux déjà envoyés.

## Entretien

`Calendar.js` expose les fonctions utilisées par les vues. Les calculs de dates
sont dans `Dates.js`, les événements dans `Events.js`, la validation du
formulaire dans `EventEditor.js` et les rappels dans `Reminders.js`.
`Panel.qml` coordonne `MonthView.qml`, `DayView.qml` et `CalendarKeys.js`.
`EventForm.qml` délègue les horaires et les fuseaux à `EventTimes.qml`, les
rappels et la portée des modifications récurrentes à `EventOptions.qml`.


Les traductions françaises se modifient dans `i18n/fr.json`, puis se génèrent
avec `python3 tools/build-translations`. `i18n/Fr.js` est l’adaptateur généré,
chargé synchroniquement par QML et les modèles JavaScript. Ne pas le modifier
à la main. Les messages avec des données utilisent des paramètres `%1`, `%2`.
Le français reste explicite, indépendamment de la langue du shell.
Les erreurs connues des backends sont traduites à l’affichage par
`i18n/Backend.js`, à partir des entrées `backend.*` du même catalogue.
Les réponses inconnues restent intactes pour conserver leur diagnostic.
Les mots reconnus par les parseurs de dates, les identifiants techniques et
les métadonnées du manifeste ne sont pas des traductions d’interface.

`backends/google.py` conserve le transport et les conversions upstream.
`backends/google_profile.py` isole la vérification du compte et les points
d’enregistrement du cache ; `backends/cache.py` gère les instantanés.
`KeyField.qml` adapte les champs natifs à l’interface attendue par upstream.
Les protections contre les réponses périmées restent dans `Source.qml`.

```sh
tests/run
QT_QPA_PLATFORM=offscreen /usr/lib/qt6/bin/qmltestrunner -input tests/qt -o -,txt
node tests/sources/run.js
node tests/transport/run.js
tests/qml-smoke
tests/check-french-input
omarchy plugin validate "$PWD"
```

GitHub Actions exécute les deux premières commandes, vérifie les fichiers QML,
les scripts et le modèle d’horloge d’origine. Les tests suivants nécessitent
Omarchy et Quickshell sur le poste local.

Les tests utilisent des données synthétiques. Le test de saisie nécessite
Qt 6 et un compilateur C++ ; il ne remplace pas un essai physique du clavier.
Conserver les licences et [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
