import React, { useRef } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { NativeButton, nativeColors, nativeSpacing } from '@boilerplate/ui-common/native';

/** The barcodes printed on phone and device boxes. */
const BARCODE_TYPES = ['code128', 'code39', 'ean13', 'qr'] as const;

/** Reads one barcode with the camera, then hands it over once: a camera sees the same code many times a second. */
export function CodeScanner({
  onCode,
  onClose,
}: {
  onCode: (code: string) => void;
  onClose: () => void;
}) {
  const [permission, request] = useCameraPermissions();
  const done = useRef(false);
  if (!permission?.granted)
    return (
      <View style={styles.box}>
        <Text style={styles.text}>Camera access is needed to scan.</Text>
        <NativeButton label="Allow camera" onPress={() => void request()} />
        <NativeButton label="Cancel" onPress={onClose} />
      </View>
    );
  return (
    <View style={styles.box}>
      <CameraView
        style={styles.camera}
        barcodeScannerSettings={{ barcodeTypes: [...BARCODE_TYPES] }}
        onBarcodeScanned={({ data }) => {
          if (done.current) return;
          done.current = true;
          onCode(data);
        }}
      />
      <NativeButton label="Cancel" onPress={onClose} />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { gap: nativeSpacing.sm },
  camera: { height: 260 },
  text: { color: nativeColors.textLight },
});
