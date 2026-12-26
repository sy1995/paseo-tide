import React, { useEffect, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Platform,
  View,
} from "react-native";

// One listener per sidebar, regardless of the number of busy rows.
export function useReducedMotion() {
  const [reduced, setReduced] = useState(true);
  useEffect(() => {
    let pending = true;
    const apply = (value: boolean) => {
      if (pending) setReduced(value);
    };
    const listener = AccessibilityInfo?.addEventListener?.(
      "reduceMotionChanged",
      (value) => {
        pending = false;
        setReduced(value);
      },
    );
    const initial = AccessibilityInfo?.isReduceMotionEnabled?.();
    if (initial) void initial.then(apply, () => apply(true));
    else apply(false);
    return () => {
      pending = false;
      listener?.remove();
    };
  }, []);
  return reduced;
}

// Animate only the halo. The solid core and text remain legible at every phase.
export function WorkPulse({
  color,
  reduced,
}: {
  color: string;
  reduced: boolean;
}) {
  const [phase] = useState(() =>
    Animated?.Value ? new Animated.Value(0) : null,
  );
  useEffect(() => {
    if (!phase) return;
    phase.setValue(0);
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence(
        [1, 0].map((toValue) =>
          Animated.timing(phase, {
            toValue,
            duration: 1050,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: Platform.OS !== "web",
            isInteraction: false,
          }),
        ),
      ),
    );
    loop.start();
    return () => loop.stop();
  }, [phase, reduced]);
  return (
    <View
      accessible={false}
      style={{
        width: 12,
        height: 12,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      {phase ? (
        <Animated.View
          style={{
            position: "absolute",
            width: 12,
            height: 12,
            borderRadius: 6,
            backgroundColor: color,
            opacity: phase.interpolate({
              inputRange: [0, 1],
              outputRange: [0.1, 0.31],
            }),
            transform: [
              {
                scale: phase.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.58, 1.08],
                }),
              },
            ],
          }}
        />
      ) : null}
      <View
        style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }}
      />
    </View>
  );
}
