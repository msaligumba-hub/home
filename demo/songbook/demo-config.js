window.DEMO = {
  key: 'demo_songbook',
  api: 'https://script.google.com/macros/s/DEMO_SONGBOOK/exec',
  storageKeys: ['ss.'],
  openFirst: true,
  hint: 'Sign in as <code>Demo Admin</code>, <code>Demo Leader</code> or <code>Demo Musician</code>, PIN <code>1234</code>. Songs are public-domain hymns.',
  seed() {
    const S = window.__server;
    PropertiesService.getScriptProperties().setProperty('PASSCODE', 'demo-setup-' + Math.random().toString(36).slice(2));
    const ms = S.membersSheet_();
    [['Demo Admin', 'Admin'], ['Demo Leader', 'Leader'], ['Demo Musician', 'Musician']].forEach(([n, r]) => {
      const salt = Utilities.getUuid();
      ms.appendRow([n, r, S.hash_('1234', salt), salt, true, '']);
    });
    const songs = [
      ['amazing-grace', 'Amazing Grace', 'John Newton (1779)', 'G', `Order: Verse 1, Verse 2, Verse 3, Verse 4

[Verse 1]
G              G7        C        G
Amazing grace, how sweet the sound
G                         D
That saved a wretch like me
G               G7          C       G
I once was lost, but now am found
G         D          G
Was blind, but now I see

[Verse 2]
G                 G7         C        G
'Twas grace that taught my heart to fear
G                          D
And grace my fears relieved
G               G7       C         G
How precious did that grace appear
G           D         G
The hour I first believed

[Verse 3]
G                 G7          C        G
Through many dangers, toils and snares
G                       D
I have already come
G                 G7        C        G
'Tis grace hath brought me safe thus far
G            D          G
And grace will lead me home

[Verse 4]
G                 G7          C         G
When we've been there ten thousand years
G                       D
Bright shining as the sun
G               G7       C         G
We've no less days to sing God's praise
G             D        G
Than when we'd first begun`],
      ['holy-holy-holy', 'Holy, Holy, Holy', 'Reginald Heber (1826)', 'D', `Order: Verse 1, Verse 2, Verse 3

[Verse 1]
D      D/F#   G   D      Bm       G/A A
Holy, holy, holy! Lord God Almighty
D       D/F#    G        D        A/C#      A
Early in the morning our song shall rise to Thee
D      D/F#   G   D       Bm   E7     A
Holy, holy, holy! Merciful and mighty
G        D      Bm   Em     D/A   A7  D
God in three Persons, blessed Trinity

[Verse 2]
D      D/F#   G   D       Bm      G/A   A
Holy, holy, holy! All the saints adore Thee
D            D/F#     G       D       A/C#     A
Casting down their golden crowns around the glassy sea
D        D/F#    G      D        Bm      E7      A
Cherubim and seraphim falling down before Thee
G          D        Bm     Em      D/A   A7   D
Which wert and art and evermore shalt be

[Verse 3]
D      D/F#   G   D      Bm       G/A A
Holy, holy, holy! Lord God Almighty
D        D/F#     G       D        A/C#      A
All Thy works shall praise Thy name in earth and sky and sea
D      D/F#   G   D       Bm   E7     A
Holy, holy, holy! Merciful and mighty
G        D      Bm   Em     D/A   A7  D
God in three Persons, blessed Trinity`],
      ['it-is-well', 'It Is Well with My Soul', 'Horatio Spafford (1873)', 'C', `Order: Verse 1, Chorus, Verse 2, Chorus, Verse 3, Chorus

[Verse 1]
C              F       C        Am     D7      G
When peace like a river attendeth my way
C            F        C       Dm      G
When sorrows like sea billows roll
C          F       C         E7       Am
Whatever my lot, Thou hast taught me to say
C        F      C     G7     C
It is well, it is well with my soul

[Chorus]
G             C
It is well (it is well)
G7            C
With my soul (with my soul)
F        C     G7     C
It is well, it is well with my soul

[Verse 2]
C            F        C          Am       D7      G
My sin, oh, the bliss of this glorious thought
C           F       C     Dm    G
My sin, not in part, but the whole
C         F          C        E7       Am
Is nailed to the cross, and I bear it no more
C          F      C      G7     C
Praise the Lord, praise the Lord, O my soul

[Verse 3]
C         F        C       Am     D7      G
And Lord, haste the day when my faith shall be sight
C          F          C       Dm      G
The clouds be rolled back as a scroll
C           F         C          E7      Am
The trump shall resound, and the Lord shall descend
C        F         C      G7     C
Even so, it is well with my soul`],
      ['blessed-assurance', 'Blessed Assurance', 'Fanny Crosby (1873)', 'D', `Order: Verse 1, Chorus, Verse 2, Chorus

[Verse 1]
D                G          D
Blessed assurance, Jesus is mine
D                 E7           A
Oh, what a foretaste of glory divine
D               G          D
Heir of salvation, purchase of God
G              D      A7      D
Born of His Spirit, washed in His blood

[Chorus]
D                     G       D
This is my story, this is my song
D                     E7         A
Praising my Savior all the day long
D                     G       D
This is my story, this is my song
G               D       A7      D
Praising my Savior all the day long

[Verse 2]
D                 G          D
Perfect submission, all is at rest
D                  E7         A
I in my Savior am happy and blest
D               G          D
Watching and waiting, looking above
G            D       A7      D
Filled with His goodness, lost in His love`],
      ['come-thou-fount', 'Come Thou Fount', 'Robert Robinson (1758)', 'E', `Order: Verse 1, Verse 2, Verse 3

[Verse 1]
E                  A          E
Come, Thou Fount of every blessing
E                B          E
Tune my heart to sing Thy grace
E                    A          E
Streams of mercy, never ceasing
E              B          E
Call for songs of loudest praise
B                         E
Teach me some melodious sonnet
B                      E
Sung by flaming tongues above
E                 A          E
Praise the mount, I'm fixed upon it
E              B         E
Mount of Thy redeeming love

[Verse 2]
E                 A         E
Here I raise my Ebenezer
E                B          E
Hither by Thy help I'm come
E                    A        E
And I hope, by Thy good pleasure
E                B          E
Safely to arrive at home

[Verse 3]
E                   A          E
O to grace how great a debtor
E               B          E
Daily I'm constrained to be
E                   A          E
Let Thy goodness, like a fetter
E                B           E
Bind my wandering heart to Thee`]
    ];
    const sh = S.sheet_();
    songs.forEach(s => sh.appendRow([s[0], s[1], s[2], s[3], s[4], new Date(), 'Demo Admin']));
    const ssh = S.schedSheet_();
    const day = n => { const d = new Date(); d.setDate(d.getDate() + ((7 - d.getDay()) % 7) + n); return Utilities.formatDate(d, 'Asia/Manila', 'yyyy-MM-dd'); };
    const title = id => songs.find(s => s[0] === id)[1];
    [['set-sun1', day(0), 'Sunday Service', ['come-thou-fount', 'blessed-assurance', 'holy-holy-holy', 'amazing-grace'], { 'amazing-grace': 'A' }],
     ['set-sun2', day(7), 'Sunday Service', ['holy-holy-holy', 'it-is-well', 'amazing-grace'], {}]]
      .forEach(([id, date, name, ids, keys]) => ssh.appendRow([id, "'" + date, name, ids.join(','), ids.map(title).join(' · '), JSON.stringify(keys)]));
  }
};
