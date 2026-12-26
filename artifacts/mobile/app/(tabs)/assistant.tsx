import { Redirect } from 'expo-router';
import React from 'react';

/** The Assistant is a full page over the tabs; its tab only opens it. */
export default function AssistantTab() {
  return <Redirect href="/ask" />;
}
