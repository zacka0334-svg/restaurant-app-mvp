import React, { useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { useTheme } from '../context/ThemeContext';
import { photoFor } from '../data/menuPhotos';

// Shows the dish photo; if there is no photo (or it fails to load) it shows
// the dish's emoji instead, so the layout never breaks.
export default function DishImage({ item, width = 96, height = 96, rounded = 12, dimmed = false, style }) {
  const { colors } = useTheme();
  const [failed, setFailed] = useState(false);
  const uri = photoFor(item.name);
  const box = { width, height, borderRadius: rounded, backgroundColor: colors.surfaceAlt, opacity: dimmed ? 0.45 : 1 };

  if (!uri || failed) {
    return (
      <View style={[styles.center, box, style]}>
        <Text style={{ fontSize: Math.round(Math.min(width, height) * 0.48) }}>{item.image || '🍽️'}</Text>
      </View>
    );
  }
  return (
    <Image
      source={{ uri }}
      style={[box, style]}
      resizeMode="cover"
      onError={() => setFailed(true)}
      accessibilityLabel={item.name}
    />
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center' },
});
