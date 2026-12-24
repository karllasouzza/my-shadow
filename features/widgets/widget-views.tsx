"use no memo";
// Android draws widgets from plain functions, so the React Compiler and hooks
// cannot be used in this file.

import { getCat } from "@/shared/profile";
import {
  QUESTION_WIDGET,
  VOICE_LINK,
  VOICE_WIDGET,
  chatLinkFor,
  voiceLinkFor,
} from "@/features/widgets/widgets";
import { questionForDate } from "@/features/widgets/daily-question";
import {
  FlexWidget,
  ImageWidget,
  TextWidget,
  type HexColor,
  type WidgetInfo,
  type WidgetRepresentation,
} from "react-native-android-widget";

interface Palette {
  wall: HexColor;
  text: HexColor;
  button: HexColor;
  buttonText: HexColor;
  quietButton: HexColor;
}

const LIGHT: Palette = {
  wall: "#B9B4F0",
  text: "#15131C",
  button: "#15131C",
  buttonText: "#F3E24B",
  quietButton: "#DCD8FF",
};

const DARK: Palette = {
  wall: "#2C2752",
  text: "#F2F0FB",
  button: "#F3E24B",
  buttonText: "#15131C",
  quietButton: "#443C80",
};

const DISPLAY_FONT = "Gabarito_700Bold";
const TEXT_FONT = "InstrumentSans_600SemiBold";
const PADDING = 14;
const BUTTON_HEIGHT = 48;
/** Room for "Falar" and "Escrever" side by side. */
const BUTTONS_WIDTH = 192;
/** A smaller cat would not be recognizable. */
const MIN_CAT_HEIGHT = 48;

const LISTENING_CAT = require("@/assets/images/cat/listening.webp");
const LISTENING_RATIO = 782 / 895;
const SITTING_CAT = require("@/assets/images/cat/sitting.webp");
const SITTING_RATIO = 828 / 867;

interface LinkButtonProps {
  label: string;
  uri: string;
  background: HexColor;
  color: HexColor;
}

function LinkButton({ label, uri, background, color }: LinkButtonProps) {
  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri }}
      accessibilityLabel={label}
      style={{
        height: BUTTON_HEIGHT,
        paddingHorizontal: 18,
        borderRadius: 16,
        backgroundColor: background,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <TextWidget
        text={label}
        maxLines={1}
        style={{ fontSize: 15, fontFamily: TEXT_FONT, color }}
      />
    </FlexWidget>
  );
}

function VoiceWidget({ palette, info }: { palette: Palette; info: WidgetInfo }) {
  const catHeight = Math.max(
    MIN_CAT_HEIGHT,
    Math.min(info.height - PADDING * 2 - 26, info.width),
  );

  return (
    <FlexWidget
      clickAction="OPEN_URI"
      clickActionData={{ uri: VOICE_LINK }}
      accessibilityLabel={`Falar com ${getCat().the}`}
      style={{
        width: "match_parent",
        height: "match_parent",
        padding: PADDING,
        borderRadius: 28,
        backgroundColor: palette.wall,
        alignItems: "center",
        justifyContent: "space-between",
      }}
    >
      <ImageWidget
        image={LISTENING_CAT}
        imageHeight={Math.round(catHeight)}
        imageWidth={Math.round(catHeight * LISTENING_RATIO)}
      />
      <TextWidget
        text="Falar"
        maxLines={1}
        style={{ fontSize: 16, fontFamily: DISPLAY_FONT, color: palette.text }}
      />
    </FlexWidget>
  );
}

interface QuestionWidgetProps {
  palette: Palette;
  info: WidgetInfo;
  question: string;
}

function QuestionWidget({ palette, info, question }: QuestionWidgetProps) {
  const catHeight = Math.min(
    info.height - PADDING * 2,
    (info.width - PADDING * 2 - BUTTONS_WIDTH) / SITTING_RATIO,
  );

  return (
    <FlexWidget
      style={{
        width: "match_parent",
        height: "match_parent",
        padding: PADDING,
        borderRadius: 28,
        backgroundColor: palette.wall,
        flexDirection: "row",
        alignItems: "flex-end",
      }}
    >
      <FlexWidget
        style={{
          flex: 1,
          height: "match_parent",
          justifyContent: "space-between",
        }}
      >
        <TextWidget
          text={question}
          maxLines={2}
          truncate="END"
          style={{
            fontSize: 18,
            fontFamily: DISPLAY_FONT,
            color: palette.text,
          }}
        />
        <FlexWidget style={{ flexDirection: "row", flexGap: 8 }}>
          <LinkButton
            label="Falar"
            uri={voiceLinkFor(question)}
            background={palette.button}
            color={palette.buttonText}
          />
          <LinkButton
            label="Escrever"
            uri={chatLinkFor(question)}
            background={palette.quietButton}
            color={palette.text}
          />
        </FlexWidget>
      </FlexWidget>
      {catHeight >= MIN_CAT_HEIGHT && (
        <ImageWidget
          image={SITTING_CAT}
          imageHeight={Math.round(catHeight)}
          imageWidth={Math.round(catHeight * SITTING_RATIO)}
        />
      )}
    </FlexWidget>
  );
}

export function renderWidget(
  info: WidgetInfo,
  now: Date,
): WidgetRepresentation | null {
  if (info.widgetName === VOICE_WIDGET) {
    return {
      light: <VoiceWidget palette={LIGHT} info={info} />,
      dark: <VoiceWidget palette={DARK} info={info} />,
    };
  }
  if (info.widgetName === QUESTION_WIDGET) {
    const question = questionForDate(now);
    return {
      light: <QuestionWidget palette={LIGHT} info={info} question={question} />,
      dark: <QuestionWidget palette={DARK} info={info} question={question} />,
    };
  }
  return null;
}
