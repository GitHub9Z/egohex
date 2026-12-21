// 28-cell helmet inlays. The shell, chin, reflections and mount are shared.
// K is ink, W is glass, s/r/d are the shell, rim and shadow. Lowercase
// letters from a onward index the local palette for each occupant.
export const INLAYS = [
  {
    // 紫晶骑士
    palette: '0e0b12 fffefa 4d87a2 91c9df 38617c 9f25eb 741ab1 5895fb 2a61bf 4e4388 b855fb',
    rows: `.....KrrKKKKKKKKKKKKrrK.....
....KWKKbbbbbbbbbbbbKKrK....
...KrKbaaaaaaaaafaabbberK...
..KWKeaaaaaaaaaaaabbbbberK..
..KWKrWWbaaaaaaaaabbbbbbrK..
.KWsrWWWWaaaaaaaaabbbbbberK.
.KWsrWWWWbaaaaaaabbbbbbbbrK.
.KWssrWWKKKKKKKKKKKKKKKKerK.
KrsssKddddddddddddddddKbeKrK
KrsssKccccccccccccccddKbbKrK
KrsssKcWcccccWWcccccddKabKrK
KrsssKcWcccccWWcccccddKbbKrK
KrssKKccccccccccccccddKbbKrK
KrsKbaaaaaaaaaaaaaabbbbbbKrK
KrsKbaaaaaaaaaaaaaabbbbbbKrK
.KrKaaKaaKKaaKKKaaabbbbberK.
.KrKaaKaaKKaaKKKaaabbeKKKrK.
..KraaaaaaaaaaaaaaabbKKKrK..
..KrbaaaaaaaaaaaaaabeKKKrK..`,
  },
  {
    // 小犀牛
    palette: '0e0b12 fffefa 717075 b7b5b4 58585e 6d89a5 4c6175 818b9d 45556f',
    rows: `.....KrrssssssssssssrrK.....
....KWssssssssssssssssrK....
...KrssssssssssssssssssrK...
..KWsssssssssKKsssscKKKsrK..
..KWsrWWssssKddKKKKKscdKrK..
.KWdrWWWWsssKKKccccKcKKdKrK.
.KWsrWWWWsssKcaaaaaKcKKbKrK.
.KWssrWWssdKsccaaaaaaascKrK.
KrssssssssKKdbbbKaaaaaaacKrK
KrsssKKssKWWKbbbKaaaaaaacKrK
KrssKWWKsKWWWKccaaaaaaaacKrK
KrssKWWWKKWWbcaaaaaaaaaacKrK
KrsKWWWWKKbbaaaaaaaaaaaaaKrK
KrsKWWWWWbaaaaaaaabbaaaaaKrK
KrsKWWWWWbaaaaaaaaaabaaaaKrK
.KrKsWWWbaaaaaaaaaaabaaaarK.
.KrKcbdbcaaaaaaaaaaabaaacrK.
..KrcaaaaaaaaaaaaaaabaaarK..
..KrcaaaaacaaaaaaaaabaaarK..`,
  },
  {
    // 小黄鸭
    palette: '0e0b12 fffefa 4d87a2 91c9df 38617c c88a3d 955b25 48382c 865e37',
    rows: `.....KrrssssssdcccssrrK.....
....KWsssssssscaaacsssrK....
...KrssssssssscaadcssssrK...
..KWssssssscccaaaKKsssssrK..
..KWsrWWsccaaaaaaaaKKsssrK..
.KWsrWWWWaaaaaaaaaaaaKsssrK.
.KWsrWWWWaaaaaaaaaaaaaKssrK.
.KWssrWWaaaaaaaaaaaaaadKsrK.
KrsssscaaaaaaaaaaaaaaabKssrK
KrsssscaaaaaaaaaaaaaaabdKsrK
KrssscaaaaaaaaaaaaaaaabdKsrK
KrssscaKaaaaaKKaaaaaaabbdKrK
KrssscaKaaaaaKKaaaaaaabbdKrK
KrssscaKcKKccaaaaaaaabbbdKrK
KrsssKcccccccKKaaaaaabbbdKrK
.KrsKccccccccccKaaaaabbbdrK.
.KrsKcccccccccccKabbbbbbdrK.
..KrKcccccccccccKdbbbbbbrK..
..KrsKKKKKKKKKKKddddddddrK..`,
  },
  {
    // 红方块
    palette: '0e0b12 fffefa a65c48 f3af89 6d3c30 d33338 99212a c88382 633138 f66a6e',
    rows: `.....KrcKKKKKKKKKKKKcrK.....
....KWsKrWWWWWWWWWWWcKsK....
...KsssKrrrrrrrrrrrrcKssK...
..KWsssKrrrrrrrrrrrrcKsssK..
..KWssWWddddddddddddKKsssK..
.KWssWWWWbbbbbbbbbbbdKKsssK.
.KWssWWWWbbbbbbbbbbbdddKssK.
.KWdKsWWdbbbbbbbbbbdddddKsK.
KssKbabbbabbabbabbdddddddKsK
KeKsaaaaaaaaaaeeabbbbbbbbKsK
KcKaaaaaaWaaaaaWWaaaabbbbKsK
KcKaaaaaaWaaaaaWWaaaabbbbKsK
KcKaaWaaaaaWWaaaaabbabbbbKsK
KsKaaWaaaaaWWaaaaabbbbbbbKsK
KcKaaaaaaaaasaaaaabbbbbbbKsK
.KeaaaaaaaaaaaaaaabbbbbbbsK.
.KsaabbbbbbbbbaaaabbbbbabcK.
..KeaaaaaaaaaaaaaaabbbbaeK..
..KsaaaaaaaaaaaaaabbbbbbeK..`,
  },
  {
    // 笑脸豆
    palette: '0e0b12 fffefa 4d87a2 91c9df 38617c ffed69 e3c13a 9a821c fff4b3',
    rows: `.....KrrssssssssssssrrK.....
....KWssssssssssssssssrK....
...KrssssssssssssssssssrK...
..KWsssssssKKKKKKKssssssrK..
..KWsrWWsKKdaaabbbKKssssrK..
.KWsrWWWWdaaaaaabbbbKssssrK.
.KWsrWWWWaaddaaaabbbbKsssrK.
.KWssrWWaaaaaaaaabbbbKsssrK.
KrssssKdaaaaaaaaaabbbbKKKsrK
KrssKKKaaaaaaaaaaabbbKaabKrK
KrsKddKaaaaaaaaaaabbKdaabbrK
KrKdaaKaKaaaaaKKaabbKaaabbrK
KrKaaaaaKaaaaaKKaaaaaaaabbrK
KrKaaaaaaaaaaaaaaaaaaaaabbrK
KrKaaabaaaaaaaaaaaabaaaabbrK
.KraaabaaaaaaaaaaaacaaaabbK.
.KraaaabbbbbbbbbbbbaaaaabaK.
..KraaaaaaaaaaaaaaaaaaaarK..
..KraaaaaaaaaaaaaaaaaaaabK..`,
  },
  {
    // 小恶魔
    palette: '0e0b12 fffefa 717075 b7b5b4 58585e ce302a 8b171f f9f17a 424042',
    rows: `.....KrrKKssssssssKKrrK.....
....KWsKaaKssssssKdbKKrK....
...KrsKaaKssssssssKaabKrK...
..KWssKaaKsssssssssKaabKrK..
..KWdrWWaaKKsssssssKaabKrK..
.KWsrWWWWaaaKKKKKKKaaaabKrK.
.KWsrWWWWaaaaaaaaaaaaaabKrK.
.KWssrWWaaarraaaaaaaaaabKrK.
KrsssKaaaaaaaaaaaaaaaaabKsrK
KrsssKaaaaaaaaaaaaaaaaabKsrK
KrssKaaKKKaaaaaKKKKaaaabdKrK
KrssKaKKKKKKKKKKKKKKaaabbKrK
KrssKaKKKKKKKKKKKKKKaaabbdrK
KrsKaaKKcKKKKKKccKKKaaabbdrK
KrsKaaKKcKKKKKKccKKKaaabbdrK
.KrKaaKKKKKKKKKKKKKKaabbbrK.
.KrKaaaKKKKKKKKKKKKaaabbdrK.
..KrbaaaaKKKKKKaaaaaaabbrK..
..KrbaaaaaaaaaaaaaaaabbdrK..`,
  },
  {
    // 星际猎犬
    palette: '0e0b12 fffefa a65c48 f3af89 6d3c30 86503f 593a32 3d2722 352222 655142',
    rows: `.....KrssddedcccccddsrK.....
....KWssscbbbdcccbbbscsK....
...KssssscbbedccbbbbabbsK...
..KWssssacbceWWeabbbaccbsK..
..KWssWWaeceWWsaaaaacdccsK..
.KWssWWWWaceWWaaaaaaaadccsK.
.KWssWWWWdddddddddsaaadccsK.
.KWassWWKdddecsdWddaaaadcsK.
KssssssadddaaacccccaaaadccsK
KssasaaadccaaacccccasaadccsK
KsssacbbcbbcaaaccceaaaaedcsK
KssabbbeeddebaaaaaaaaaaadcsK
KssacbeeccccbaaaaaaaaaaadcsK
KssbbbbeccccbaaaaaaaaaaadcsK
KsscbbbecccccaaaaaaadaaadcsK
.KscbbbeddddbcaaaaaadaaacsK.
.KsbebeeebebbcaasaaadaascsK.
..KsceeeeeeebcabbaaadaassK..
..KsbeeeeeebbeebbccbeaassK..`,
  },
  {
    // 暗哨
    palette: '0e0b12 fffefa a65c48 f3af89 6d3c30 424e62 2b3447 515f77 c0f87a 677795',
    rows: `.....KrssssssssssssssrK.....
....KWsssssssssssssssssK....
...KssssssssssssssssssssK...
..KWsssssssKKKKKKssssssssK..
..KWssWWKKKccaabbKKKsssssK..
.KWssWWWWcccccccabbbKKssssK.
.KWssWWWWeccccccccabbbKsssK.
.KWsKsWWWWeccccccccabbbKssK.
KssdKcceWWeccccccccabbbKsssK
KssKcccceecccaaaacccabbbKssK
KssKccccccccaccccaccabbbKssK
KsKcccccccccaccccacccbbbbKsK
KsKccccccccccaaaaccccabbbKsK
KsKcccccccccccaaaccccabbbKsK
KssKKKKKvKKKKKvvKKKKKKKKKssK
.KsscKKKvKKKKKvvKKKKKKKcssK.
.KsKKKKKKKKKKKKKKKKKKKKKKsK.
..KscccccccccccccccccabbsK..
..KscccccccccccccccccabbsK..`,
  },
  {
    // 小青鳄
    palette: '0e0b12 fffefa 4d87a2 91c9df 38617c 75bd47 4e9738 487945 b3b2a5 e6ecd0 b6ef75',
    rows: `.....KrrssssssssssssrrK.....
....KWssssssssssssssssdK....
...KrssssKKssssKKKKssssrK...
..KWssssKccKssKaaadKssssrK..
..KWsrWWcbccKKaaaaaaKKssrK..
.KWsrWWWWaaaaaaeeeaacaKssrK.
.KWsrWWWWaaaaaeeWeeaacaKsrK.
.KWssrWWaaaaaaeKeeeaabaKsrK.
KrssssceaaaaaaeKeeeaaaaaKsrK
KrssccbbbbbbbaaeeeaaaaaaKsrK
KrscaaaaaaaaabaaaaaaaaaacKrK
KrcaaaaaaaaaaaaaaaaaaaabcKrK
KrccaaaKKaaaaaaaaaaaaaabcKrK
KrKaaaaaaaaaaaaaaaaaaabbcKrK
KrcaaaaaaaaaaaaaaaaabbbbcKrK
.KraaaaaaaaaaaaaaabbdddccrK.
.KrdeeeaaaaaaaabbbbddeeccrK.
..KrWWWeeeeeeeccccdeeeedsK..
..KrcWWWWWWWWWedddeeeeeerK..`,
  },
  {
    // 夜视猫
    palette: '0e0b12 fffefa 4d87a2 91c9df 38617c 5d6e7c 384853 a4f458 3d6876',
    rows: `.....KrrssssssssssssrrK.....
....KWssssssssssssssssrK....
...KrsssssssssssssssKKsrK...
..KWssssKKsssssssssKaaKsrK..
..KWsrWWbbKKaaaaaaKaaaaKrK..
.KWarWWWWbbbKKKKKKKaaaaKsrK.
.KWarWWWWbKKKaaaabbbbaaKsrK.
.KWssrWWKKaaaaaaaaabbbbKarK.
KrssssaKaaaaaaaaaaaabbbbKdrK
KrssssKaarsaaaaaaaaaabbbbKrK
KrsssKccbaaaaaccccccabbbbKrK
KrssKccccaaaaccccccccbbbbbrK
KrsaKcKccKKKdccKcccccdbbbbrK
KrsKacKcbKKKaacKccccdabbbbrK
KrsKaadaaaKaaaadaaaaaabbbbrK
.KrdaaaaaadaaaaaaaaaaabbbrK.
.KrsaaaaaadaaaaaaaaaaabbbrK.
..KraaaaaaaaaaaaaaaaabbbrK..
..KraaaaaaaaaaaaaaaaabbbrK..`,
  },
  {
    // 呱呱
    palette: '0e0b12 fffefa a65c48 f3af89 6d3c30 27605a c8e492 395642 b6d5d1',
    rows: `.....KrsssKKdssKKKsssrK.....
....KWsssKdWKsKWWWKssssK....
...KssssKdWWWKWWWWWKssssK...
..KWssssKWKWWKWKKWWKKssssK..
..KWssWWKWKWWKWKKWWcaKKssK..
.KWssWWWWKWWKsKWWWKaaaaKssK.
.KWssWWWWdKKaaaKKKaaaaaaKsK.
.KWsssWWaaaaaaaaaaaaaaaacsK.
KsssKaaaaaaaaaaaaaaaaaaacKsK
KsssKaaaaaaaaaaaaaaaaaaaaKsK
KssKaaaKKKKKKKKKKKKKaaaaacsK
KssKaaKbbbbbbbbbbbbbKaaaacsK
KssKaKbbbbbbbbbbbbbbbKaaacsK
KssKaKbbbbbbbbbbbbbbbKaaacsK
KssKaKbbbbKKKKbbbbbbbKaaacsK
.KsKaKbbbbbbbbbbbbbbbKaacsK.
.KsKaaKbbbbbbbbbbbbbKaaadsK.
..KsaaaKKKKKKKKKKKKKcaaasK..
..KsaaaaaaaaaaaaaaaaaaacsK..`,
  },
  {
    // 机械战警
    palette: '0e0b12 fffefa a65c48 f3af89 6d3c30 838d95 474e57 33353d 526573 e67b8a',
    rows: `.....KrssssssssssssssrK.....
....KWsssssssssssssssssK....
...KssssssssssssssssdKssK...
..KWsssssssssKKKKKssdKsKsK..
..KWssWWsdKKKaadddKKKdKssK..
.KWssWWWWKaaaaaaaadddKKsssK.
.KWssWWWWaaaaaaaaaadddKKdsK.
.KWssaWWaaaaaaaaaaadddKbKsK.
KsssssKaaWWaaaaaaaaadKKdKssK
KssssKaaaaaaaaaaaaaaKccKbKsK
KsssdKaaaaaaaaaaaaaaKccKdKsK
KsssKKddddddddKKKKaaKKKKdKsK
KssKaaaaaaaaaaddddKcddccKKsK
KsssKKKKKKKKKKKKKKKdacKKcKsK
KsssKKKeKKKKKeeKKKKddcKKcKsK
.KssKKKKKKKKKKKKKKKddcKKdsK.
.KssKaaaaaaaaaaaaacddcKKdsK.
..KsKaaaaaaaaaaaaaabddbcsK..
..KsKaaaaaaaaaaaaaaaKKKKsK..`,
  },
  {
    // 夜行蝠
    palette: '0e0b12 fffefa a65c48 f3af89 6d3c30 342727 24191a 91908e f9e74f f16472',
    rows: `.....KrssssssssssssssrK.....
....KWsssssssssssssssssK....
...KssssKKKssssssKKKKsssK...
..KWsssKbbbKssssKaabbKsssK..
..KWssWWabbbKssKaaaabbKssK..
.KWssWWWWbbbKssKaaaabbKsssK.
.KWssWWWWbKKKKKaaaabKKKsssK.
.KWsscWWbKaaaaaaaaaabbbKssK.
KssssbaaaaaaaaaaaaaaaabbKssK
KsssbaaaaaddaaaaaaaaabbbKssK
KsssKaaKaaaaaaKKaaaaaabbbKsK
KssKaaKvKaaaaKvvKaaaaabbbKsK
KssKaaKvKaKKaKvvKaaaaabbbKsK
KesKaabvKKeeKKvvKaaaaaaabKsK
KssKcccKcKeeKcbKcccccccccbsK
.KsKccccccbbcccccccccccccsK.
.KsbccccccccccccccccccccKsK.
..KsKccccccccccccccccccssK..
..KsKKKccccccccccccccccKsK..`,
  },
  {
    // 黑金国王
    palette: '0e0b12 fffefa 4d87a2 91c9df 38617c 292626 424143 f9e64f 868686',
    rows: `.....KrrKKKsssssssKKrrK.....
....KWsKaaaKssssdKaaaKrK....
...KrsKaaaaKKKKKKaaaaaKrK...
..KWssKbaaKcKcKcKaaaaaKsrK..
..KWsrWWaaKcccccKaaaaaKsrK..
.KWsrWWWWKKKKKKKKaaaaaKdsrK.
.KWsrWWWWaaaaaaaaaaaaaKKdrK.
.KWssrWWaaaaaaaabaaaaaaaKrK.
KrssKaababbbbaaaaaaaaaaaaKrK
KrsKaaaKaaaaaaaKaaaaaaaaaKrK
KrsKbbaKaaaaaaaKaaaaabaaaarK
KrKbKKaaaaaaaaaaabaKKKaaaarK
KrKKWWKKKKKKKKKKKKKWWWKaaarK
KrKKWWWWWWWWWWWWWWWWWWKaaarK
KrKKWWWWWWWWWWWWvWWWWWKaaarK
.KrKWWWWWWWWWWvvvvvWWWKaarK.
.KrKWWWWWWWWWWWWvWWWWWKaarK.
..KrKKWWWWWWWWWWWWWWKKaarK..
..KraaKKKKKKKKKKKKKKaaaarK..`,
  },
  {
    // 奶油吐司
    palette: '0e0b12 fffefa 717075 b7b5b4 58585e dfb145 99712d 705b38 d59d33 f1cf64',
    rows: `.....KrrssssssssssssrrK.....
....KWssssssssssssssssrK....
...KrssssssssssssssssssrK...
..KWssssssssssssssssssssrK..
..KWsrWWssssssKKKKKKssssrK..
.KWsrWWWWsscccdaaaaaKKKsssK.
.KWsrWWWWccdaaaaaaaaaaaKdrK.
.KWssrWWcaaeeaaaaaddbaaaKrK.
KrsssccdaaaeeaaaabWWWddaeKrK
KrsscWbaaaaaaaaadWWWsebdaKrK
KrsdraaaaaaaaaaadWWseWbdadrK
KrsdWdaaaaaaaaaabWdWWWbaaarK
KrsKWdaaaaaaaaaaaaWWWbaaaarK
KrssKaadaadaaaaaaadbdaaaaarK
KrssKaadaaaaaaaaaaaaaaaaadrK
.KrsKaaaaaaaaaaaaaaaaaaddaK.
.KrsdKbaaaaaaaaaaabbbddbbrK.
..KrsKbbbbbbbbbbbbbbbbbbaK..
..KrsdKbbbbbbbbbbbbbbbbbrK..`,
  },
]
