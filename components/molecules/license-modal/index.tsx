import {
  AppModal,
  AppModalContent,
  AppModalHandle,
  AppModalHeader,
} from "@/components/molecules/app-modal";
import { Button } from "@/components/ui/button";
import { Text } from "@/components/ui/text";
import { ScrollView, useWindowDimensions } from "react-native";

export interface License {
  title: string;
  text: string;
}

interface LicenseModalProps {
  /** Null keeps the window closed. */
  license: License | null;
  onClose: () => void;
}

/** The full text of a license, which must be readable without the internet. */
export function LicenseModal({ license, onClose }: LicenseModalProps) {
  const { height } = useWindowDimensions();

  return (
    <AppModal open={license !== null} onOpenChange={onClose}>
      <AppModalContent>
        <AppModalHandle className="mb-0" />
        <AppModalHeader title={license?.title ?? ""} />
        <ScrollView
          style={{ maxHeight: height * 0.65 }}
          contentContainerStyle={{ paddingHorizontal: 24, gap: 12 }}
        >
          {license?.text.split("\n\n").map((paragraph, index) => (
            <Text key={index} className="text-sm" selectable>
              {paragraph}
            </Text>
          ))}
        </ScrollView>
        <Button className="mx-5 mt-4" onPress={onClose}>
          <Text>Fechar</Text>
        </Button>
      </AppModalContent>
    </AppModal>
  );
}
