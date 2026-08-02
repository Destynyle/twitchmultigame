import { Link } from 'react-router-dom'
import Footer from '../components/Footer'

export default function Guide() {
  return (
    <div className="page mx-auto max-w-3xl p-6">
      <Link to="/" className="text-sm text-white/40 hover:text-white">
        ← Config
      </Link>
      <h1 className="display mb-6 mt-2 text-2xl">Guide du streamer</h1>

      <Section title="1. Mise en place (de zéro à en live)">
        <ol className="list-decimal space-y-1 pl-5 text-white/80">
          <li>Sur la page Config, entre le nom de ta chaîne Twitch.</li>
          <li>
            Crée une playlist, puis <b>cherche tes morceaux</b> directement dans le champ
            « Chercher un morceau ». Titre, artiste et pochette se remplissent tout seuls.
          </li>
          <li>Renseigne l'artiste pour activer le <b>combo</b>, les <b>featurings</b> et les <b>pièges malus</b>.</li>
          <li>Clique « Lancer le panneau de contrôle ».</li>
          <li>Ouvre l'overlay (bouton « Ouvrir l'overlay ») et ajoute-le dans OBS (voir §4).</li>
          <li>« Démarrer » lance la manche : le chat devine, les scores montent en direct.</li>
        </ol>
        <p className="mt-3 rounded-lg border border-emerald-400/25 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
          ✅ <b>Rien à configurer pour jouer.</b> La recherche passe par iTunes, qui ne demande
          ni compte, ni clé, ni abonnement — que tu sois chez Spotify, Deezer ou nulle part. Elle
          joue des <b>extraits de 30&nbsp;s</b>, ce qui suffit pour une manche. Connecter Spotify
          (§5) n'ajoute que <i>ta bibliothèque</i> et le son complet.
        </p>
      </Section>

      <Section title="2. L'allure de l'overlay">
        <p className="mb-2 text-white/70">
          Deux réglages indépendants, tous deux sur la page Config, appliqués à la page overlay.
        </p>
        <p className="mb-1 font-medium">Thème</p>
        <ul className="mb-3 space-y-1 pl-5 text-white/80">
          <li>🌃 <b>Minuit</b> — sobre, violet profond. Le défaut.</li>
          <li>🌹 <b>Le Petit Prince</b> — serif, or et bleu nuit, ciel étoilé derrière la pochette.</li>
          <li>
            🕹️ <b>PlayStation 2</b> — palette d'époque, libellés en chasse fixe, coins carrés. Ce
            thème impose sa <b>pochette 3D rétro</b> : basse résolution, tramage, sommets qui
            accrochent. C'est voulu.
          </li>
        </ul>
        <p className="mb-1 font-medium">Pochette</p>
        <ul className="space-y-1 pl-5 text-white/80">
          <li>
            🖼️ <b>Image</b> — la pochette à plat. Le défaut, et le plus léger : l'overlay ne
            télécharge aucun moteur 3D.
          </li>
          <li>
            💿 <b>3D studio</b> — la pochette flotte et tourne, avec de vraies réflexions. Ajoute
            ~236&nbsp;Ko <b>sur la page overlay uniquement</b>, chargés une fois.
          </li>
        </ul>
        <p className="mt-3 rounded-lg border border-amber-400/25 bg-amber-500/10 px-3 py-2 text-sm text-amber-200">
          🖱️ En 3D, tu peux <b>attraper la pochette à la souris</b> pour la faire tourner. Mais une
          source navigateur OBS ne reçoit pas la souris : ça ne marche que dans un onglet normal, ou
          via clic droit sur la source → <b>Interagir</b>. La rotation automatique, elle, tourne
          toujours — c'est ce que voient les viewers.
        </p>
      </Section>

      <Section title="3. Comment marquent les points">
        <ul className="space-y-1 pl-5 text-white/80">
          <li>🎵 <b>Titre</b> : le 1er qui le trouve marque le max ; dans la fenêtre de 5s les suivants marquent un peu moins (dégressif 3 → 1).</li>
          <li>🎸 <b>Artiste</b> : même barème, <b>cible séparée</b> avec sa propre fenêtre. Titre <i>ou</i> artiste rapportent indépendamment.</li>
          <li>🎯 <b>Combo</b> : titre <b>et</b> artiste dans le <b>même message</b> = (titre + artiste) <b>×1.5</b> (récompense car plus long à taper).</li>
          <li>🎤 <b>Featuring</b> : +1 par feat trouvé, indépendant ; révélé sur l'overlay dès qu'il tombe.</li>
          <li>🔥 <b>Streak</b> : trouver des manches consécutives augmente ton multiplicateur (s'empile sur le combo). Un malus le casse.</li>
          <li>💀 <b>Malus</b> : taper un terme piège configuré par le streamer fait perdre des points (−1, −2, −3…).</li>
        </ul>
      </Section>

      <Section title="4. Ajouter l'overlay dans OBS">
        <ol className="list-decimal space-y-1 pl-5 text-white/80">
          <li>Dans OBS : Sources → + → <b>Source navigateur</b>.</li>
          <li>URL : l'adresse <code className="chip">/overlay</code> de cette app (ex : <code className="chip">http://localhost:5173/overlay</code>).</li>
          <li>Largeur 1920, hauteur 1080. Le fond est transparent.</li>
          <li>Garde le panneau de contrôle ouvert dans le <b>même navigateur, sur le même PC</b> : la synchro se fait sans serveur (BroadcastChannel).</li>
          <li>Le son de la musique vient de l'onglet contrôle — capture-le via l'audio bureau d'OBS.</li>
        </ol>
        <p className="mt-3 mb-1 font-medium">🎧 Éviter les strikes DMCA sur la VOD</p>
        <p className="mb-2 text-white/70">
          Aucun mode ne « strip » automatiquement la musique : c'est <b>ton routage OBS</b> qui rend
          la VOD safe. Le mieux : mets la musique sur une <b>piste audio séparée exclue de la VOD</b>.
        </p>
        <ol className="list-decimal space-y-1 pl-5 text-white/80">
          <li>
            Choisis le mode <b>App Spotify</b> (Connexions → réglages → Lecture). Le son sort alors de
            l'app desktop, <b>appli séparée</b> facile à isoler (Premium requis). YouTube se capture
            pareil via sa propre source.
          </li>
          <li>
            Dans OBS : capture la musique via une source dédiée (Application Audio Capture / l'app
            Spotify), <b>pas</b> mélangée au reste.
          </li>
          <li>
            Mixer audio avancé → Propriétés audio → décoche la <b>piste VOD/enregistrement</b> pour
            cette source (garde-la sur la piste live). Les viewers entendent, la VOD non.
          </li>
        </ol>
      </Section>

      <Section title="5. Connecter Spotify — optionnel">
        <p className="mb-2 text-white/60">
          <b>Tu peux ignorer toute cette section.</b> Lire le chat ne demande rien (lecture
          anonyme), et chercher comme jouer de la musique non plus (§1). Connecter Spotify n'apporte
          que deux choses : importer <b>tes</b> playlists, et jouer les <b>titres complets</b> via
          l'app desktop (Premium requis) au lieu des extraits de 30&nbsp;s. Ça se configure{' '}
          <b>une seule fois</b>, avec <b>ta propre</b> app Spotify (gratuite). Aucun serveur, aucun
          secret.
        </p>
        <p className="mb-2 rounded bg-indigo-500/10 px-2 py-1 text-indigo-300">
          📋 Le <b>Redirect URI exact</b> à coller dans le dashboard est affiché dans le panneau{' '}
          <b>Connexions → réglages</b>, avec un bouton « copier ». Il s'adapte tout seul :{' '}
          <code className="chip mx-1">https://127.0.0.1:5173/…</code> en dev,
          ton URL <code className="chip mx-1">…github.io/…</code> en prod.
          Copie-le de là plutôt que de le retaper.
        </p>
        <p className="mb-1 font-medium">Spotify — étapes</p>
        <ol className="mb-3 list-decimal space-y-1 pl-5 text-white/80">
          <li>Va sur <code className="chip">developer.spotify.com/dashboard</code> → <b>Create app</b>.</li>
          <li>
            Dans <b>Redirect URIs</b> : colle l'adresse Spotify affichée dans Réglages (bouton
            copier). API : coche <b>Web API</b>.
          </li>
          <li>
            Mode dev = <b>User Management</b> : ajoute le nom + email Spotify des comptes autorisés
            (≤25). Ta propre app, ta whitelist.
          </li>
          <li>Copie le <b>Client ID</b> → colle-le dans Réglages → « Connecter Spotify ».</li>
        </ol>
        <p className="mb-2 rounded bg-amber-500/10 px-2 py-1 text-amber-300">
          ⚠️ En <b>dev</b> uniquement, lance l'app sur <b>https://127.0.0.1:5173</b> (Spotify refuse{' '}
          <code className="chip mx-1">localhost</code>, exige l'IP loopback en
          HTTPS). Accepte le certificat auto-signé. En <b>prod</b> (github.io) c'est déjà du HTTPS,
          rien à faire.
        </p>
        <p className="mb-1 font-medium">Twitch login (optionnel — auto-remplit ta chaîne)</p>
        <ol className="list-decimal space-y-1 pl-5 text-white/80">
          <li>Le chat se lit <b>sans ça</b> : tape juste ton nom de chaîne. Ceci n'est qu'un confort.</li>
          <li>Si tu veux : app sur <code className="chip">dev.twitch.tv/console/apps</code>.</li>
          <li>OAuth Redirect URL : l'adresse <b>Twitch</b> affichée dans Réglages (chemin <b>/auth/twitch</b>).</li>
          <li>Type de client : <b>Publique</b>. Copie le Client ID → Réglages.</li>
        </ol>
      </Section>

      <Footer />
    </div>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel mb-6 p-4">
      <h2 className="display mb-2 text-base">{title}</h2>
      {children}
    </section>
  )
}
