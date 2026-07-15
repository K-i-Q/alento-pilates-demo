import type {CSSProperties} from "react";
import {
  AbsoluteFill,
  Composition,
  Easing,
  Img,
  Sequence,
  interpolate,
  registerRoot,
  staticFile,
  useCurrentFrame,
} from "remotion";

const FPS = 30;
const SCENE_DURATION = 90;
const COMPOSITION_DURATION = 720;

const palette = {
  chalk: "#F5F1E8",
  ink: "#173D35",
  pool: "#82C8C8",
  apricot: "#E7A27E",
  sage: "#B8C8B8",
  darkPool: "#347F80",
} as const;

type SceneDefinition = {
  eyebrow: string;
  title: string;
  description: string;
  image: string;
  background: string;
  accent: string;
  reverse?: boolean;
};

const scenes: readonly SceneDefinition[] = [
  {
    eyebrow: "ALENTO PILATES",
    title: "Movimento que acolhe",
    description:
      "Um estúdio contemporâneo para construir força, mobilidade e presença no seu próprio ritmo.",
    image: "video-hero.png",
    background: palette.chalk,
    accent: palette.apricot,
  },
  {
    eyebrow: "O MÉTODO",
    title: "Precisão com escuta",
    description:
      "Princípios clássicos do Pilates conduzidos com atenção individual, respiração e progressão consciente.",
    image: "video-method.png",
    background: "#DFECE7",
    accent: palette.pool,
    reverse: true,
  },
  {
    eyebrow: "MODALIDADES",
    title: "Cada corpo, um caminho",
    description:
      "Aulas individuais, em dupla, no mat e acompanhamento para diferentes momentos e objetivos.",
    image: "video-modalities.png",
    background: "#F4E8DE",
    accent: palette.apricot,
  },
  {
    eyebrow: "O AMBIENTE",
    title: "Espaço para respirar",
    description:
      "Luz natural, equipamentos selecionados e uma atmosfera serena para praticar com conforto.",
    image: "video-space.png",
    background: "#DDEEEE",
    accent: palette.darkPool,
    reverse: true,
  },
  {
    eyebrow: "INSTRUTORES",
    title: "Presença em cada detalhe",
    description:
      "Profissionais que observam, orientam e adaptam a prática com técnica, cuidado e proximidade.",
    image: "video-instructors.png",
    background: palette.chalk,
    accent: palette.sage,
  },
  {
    eyebrow: "BENEFÍCIOS",
    title: "Força que acompanha",
    description:
      "Mais consciência corporal, mobilidade, estabilidade e bem-estar para os movimentos da vida real.",
    image: "video-benefits.png",
    background: "#E0EDE7",
    accent: palette.pool,
    reverse: true,
  },
  {
    eyebrow: "DEPOIMENTOS ILUSTRATIVOS",
    title: "Movimento que encontra eco",
    description:
      "Relatos fictícios dão voz a uma prática consistente, humana e possível.",
    image: "video-testimonials.png",
    background: "#F4E5DA",
    accent: palette.apricot,
  },
  {
    eyebrow: "CONTATO",
    title: "Seu próximo respiro",
    description:
      "Conheça o estúdio, converse com a equipe e descubra a modalidade que combina com você.",
    image: "video-contact.png",
    background: "#D9E9E8",
    accent: palette.darkPool,
    reverse: true,
  },
] as const;

const clamp = {
  extrapolateLeft: "clamp",
  extrapolateRight: "clamp",
} as const;

const ElasticLine = ({accent, reverse}: {accent: string; reverse: boolean}) => {
  const frame = useCurrentFrame();
  const lineProgress = interpolate(frame, [0, 28], [0.18, 1], {
    ...clamp,
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });
  const dotX = interpolate(frame, [0, 28], [0, 236], {
    ...clamp,
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  return (
    <div
      style={{
        alignItems: "center",
        display: "flex",
        flexDirection: reverse ? "row-reverse" : "row",
        height: 24,
        justifyContent: "flex-start",
        marginTop: 32,
        position: "relative",
        width: 256,
      }}
    >
      <div
        style={{
          backgroundColor: accent,
          borderRadius: 999,
          height: 3,
          scale: `${lineProgress} 1`,
          transformOrigin: reverse ? "right center" : "left center",
          width: 256,
        }}
      />
      <div
        style={{
          backgroundColor: palette.chalk,
          border: `5px solid ${palette.ink}`,
          borderRadius: "50%",
          height: 18,
          left: reverse ? "auto" : dotX,
          position: "absolute",
          right: reverse ? dotX : "auto",
          width: 18,
        }}
      />
    </div>
  );
};

const CalibrationMark = ({
  style,
  accent,
}: {
  style: CSSProperties;
  accent: string;
}) => (
  <div
    style={{
      height: 32,
      position: "absolute",
      width: 32,
      ...style,
    }}
  >
    <div
      style={{
        backgroundColor: accent,
        height: 2,
        left: 0,
        position: "absolute",
        top: 0,
        width: 32,
      }}
    />
    <div
      style={{
        backgroundColor: accent,
        height: 32,
        left: 0,
        position: "absolute",
        top: 0,
        width: 2,
      }}
    />
  </div>
);

const Screenshot = ({scene}: {scene: SceneDefinition}) => {
  const frame = useCurrentFrame();
  const direction = scene.reverse ? -1 : 1;

  return (
    <div
      style={{
        alignItems: "center",
        display: "flex",
        flex: "0 0 1088px",
        height: 760,
        justifyContent: "center",
        opacity: interpolate(frame, [0, 18], [0.92, 1], {
          ...clamp,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
        }),
        position: "relative",
        translate: `${interpolate(frame, [0, 22], [direction * 24, 0], {
          ...clamp,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
        })}px 0px`,
      }}
    >
      <div
        style={{
          backgroundColor: "rgba(23, 61, 53, 0.14)",
          borderRadius: 34,
          filter: "blur(16px)",
          height: 655,
          position: "absolute",
          translate: "16px 22px",
          width: 1048,
        }}
      />
      <div
        style={{
          backgroundColor: "#FFFFFF",
          border: `2px solid ${palette.ink}22`,
          borderRadius: 28,
          boxShadow: "0 20px 60px rgba(23, 61, 53, 0.12)",
          height: 675,
          overflow: "hidden",
          padding: 10,
          position: "relative",
          width: 1080,
        }}
      >
        <Img
          src={staticFile(scene.image)}
          style={{
            backgroundColor: "#FFFFFF",
            borderRadius: 18,
            height: "100%",
            objectFit: "contain",
            width: "100%",
          }}
        />
      </div>
      <CalibrationMark
        accent={scene.accent}
        style={{left: -8, top: 18}}
      />
      <CalibrationMark
        accent={scene.accent}
        style={{bottom: 18, right: -8, rotate: "180deg"}}
      />
    </div>
  );
};

const Copy = ({scene, index}: {scene: SceneDefinition; index: number}) => {
  const frame = useCurrentFrame();
  const direction = scene.reverse ? 1 : -1;

  return (
    <div
      style={{
        display: "flex",
        flex: "1 1 0",
        flexDirection: "column",
        justifyContent: "center",
        minWidth: 0,
        opacity: interpolate(frame, [0, 14], [0.88, 1], {
          ...clamp,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
        }),
        textAlign: scene.reverse ? "right" : "left",
        translate: `${interpolate(frame, [0, 20], [direction * 18, 0], {
          ...clamp,
          easing: Easing.bezier(0.22, 1, 0.36, 1),
        })}px 0px`,
      }}
    >
      <div
        style={{
          alignItems: "center",
          color: palette.ink,
          display: "flex",
          flexDirection: scene.reverse ? "row-reverse" : "row",
          fontFamily: 'Arial, Helvetica, sans-serif',
          fontSize: 25,
          fontWeight: 700,
          gap: 18,
          letterSpacing: 5,
          lineHeight: 1,
        }}
      >
        <span>{String(index + 1).padStart(2, "0")}</span>
        <span
          style={{
            backgroundColor: scene.accent,
            borderRadius: 999,
            display: "block",
            height: 10,
            width: 10,
          }}
        />
        <span>{scene.eyebrow}</span>
      </div>
      <h1
        style={{
          color: palette.ink,
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSize: 96,
          fontWeight: 400,
          letterSpacing: -4.6,
          lineHeight: 0.96,
          margin: "38px 0 30px",
        }}
      >
        {scene.title}
      </h1>
      <p
        style={{
          color: "#31554D",
          fontFamily: 'Arial, Helvetica, sans-serif',
          fontSize: 34,
          fontWeight: 400,
          letterSpacing: -0.7,
          lineHeight: 1.35,
          margin: 0,
        }}
      >
        {scene.description}
      </p>
      <ElasticLine accent={scene.accent} reverse={Boolean(scene.reverse)} />
    </div>
  );
};

const Scene = ({scene, index}: {scene: SceneDefinition; index: number}) => {
  const frame = useCurrentFrame();
  const curtainWidth = interpolate(frame, [0, 20], [160, 0], {
    ...clamp,
    easing: Easing.bezier(0.76, 0, 0.24, 1),
  });

  return (
    <AbsoluteFill
      style={{
        backgroundColor: scene.background,
        color: palette.ink,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          backgroundColor: `${scene.accent}26`,
          borderRadius: "50%",
          height: 510,
          position: "absolute",
          right: scene.reverse ? "auto" : -185,
          left: scene.reverse ? -185 : "auto",
          top: -250,
          width: 510,
        }}
      />
      <div
        style={{
          alignItems: "center",
          display: "flex",
          flexDirection: scene.reverse ? "row-reverse" : "row",
          gap: 72,
          height: "100%",
          padding: "100px 80px",
          position: "relative",
          width: "100%",
        }}
      >
        <Copy scene={scene} index={index} />
        <Screenshot scene={scene} />
      </div>
      <div
        style={{
          backgroundColor: scene.accent,
          bottom: 0,
          opacity: 0.9,
          position: "absolute",
          right: scene.reverse ? "auto" : 0,
          left: scene.reverse ? 0 : "auto",
          top: 0,
          width: curtainWidth,
        }}
      />
    </AbsoluteFill>
  );
};

export const AlentoShowcase = () => (
  <AbsoluteFill style={{backgroundColor: palette.chalk}}>
    {scenes.map((scene, index) => (
      <Sequence
        durationInFrames={SCENE_DURATION}
        from={index * SCENE_DURATION}
        key={scene.image}
        name={`${String(index + 1).padStart(2, "0")} · ${scene.eyebrow}`}
      >
        <Scene scene={scene} index={index} />
      </Sequence>
    ))}
  </AbsoluteFill>
);

const RemotionRoot = () => (
  <Composition
    component={AlentoShowcase}
    durationInFrames={COMPOSITION_DURATION}
    fps={FPS}
    height={1080}
    id="AlentoShowcase"
    width={1920}
  />
);

registerRoot(RemotionRoot);
