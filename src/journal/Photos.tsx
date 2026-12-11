import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Photo } from "./types";
import { resolvePhoto } from "../cloud/sync";
import { JOURNAL_BLUE } from "./dates";
export function JournalPhoto({
  photo,
  scope,
  thumbnail = false,
  fullSize = false,
}: {
  photo: Photo;
  scope: string;
  thumbnail?: boolean;
  fullSize?: boolean;
}) {
  const [uri, setUri] = useState<string | null>(null),
    [error, setError] = useState(false),
    [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let active = true;
    setUri(null);
    setError(false);
    resolvePhoto(scope, photo)
      .then((value) => {
        if (active) {
          setUri(value);
          if (!value) setError(true);
        }
      })
      .catch(() => {
        if (active) setError(true);
      });
    return () => {
      active = false;
    };
  }, [scope, photo.fileName, photo.remotePath, attempt]);
  return uri && !error ? (
    <Image
      accessibilityLabel={
        thumbnail ? "First photo for this day" : "Journal photo"
      }
      source={{ uri }}
      resizeMode={fullSize ? "contain" : "cover"}
      style={StyleSheet.absoluteFill}
      onError={() => setError(true)}
    />
  ) : (
    <View style={styles.empty}>
      {error ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Retry loading photo"
          onPress={() => setAttempt((value) => value + 1)}
          style={styles.retry}
        >
          <Text style={[styles.message, thumbnail && { fontSize: 8 }]}>
            {thumbnail ? "↻" : "Photo unavailable · Tap to retry"}
          </Text>
        </Pressable>
      ) : (
        <ActivityIndicator size="small" color={JOURNAL_BLUE} />
      )}
    </View>
  );
}
export function PhotoStack({
  photos,
  scope,
  onOpen,
}: {
  photos: Photo[];
  scope: string;
  onOpen: (index: number) => void;
}) {
  return (
    <View style={styles.stack}>
      {photos.map((photo, index) => (
        <Pressable
          key={photo.id}
          accessibilityRole="button"
          accessibilityLabel={`Open photo ${index + 1} of ${photos.length}`}
          onPress={() => onOpen(index)}
          style={[
            styles.card,
            {
              marginTop: index === 0 ? 14 : -30,
              marginLeft: index % 2 === 0 ? 4 : 16,
              transform: [{ rotate: index % 2 === 0 ? "-6deg" : "6deg" }],
              zIndex: index,
            },
          ]}
        >
          <JournalPhoto photo={photo} scope={scope} />
        </Pressable>
      ))}
    </View>
  );
}
const styles = StyleSheet.create({
  stack: { paddingTop: 12, paddingBottom: 24 },
  card: {
    width: 210,
    height: 190,
    backgroundColor: "#FFE9FA",
    borderRadius: 5,
    overflow: "hidden",
  },
  empty: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    backgroundColor: "#F5D9ED",
  },
  retry: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    padding: 12,
  },
  message: {
    fontFamily: "DMSans_400Regular",
    color: JOURNAL_BLUE,
    textAlign: "center",
    fontSize: 13,
  },
});
