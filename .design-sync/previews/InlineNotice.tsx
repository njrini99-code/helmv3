import * as React from 'react';
import { InlineNotice } from 'helmv3';

const noop = () => {};
const col: React.CSSProperties = { display: 'grid', gap: 16, maxWidth: 520 };

export const WithRetry = () => (
  <InlineNotice
    title="Availability could not refresh"
    body="The last confirmed information from Tuesday is still shown."
    onRetry={noop}
  />
);

export const Retrying = () => (
  <InlineNotice
    title="Scores could not refresh"
    body="The last confirmed scores are still shown."
    onRetry={noop}
    retrying
  />
);

export const Variants = () => (
  <div style={col}>
    <InlineNotice title="Weather could not load for the Pinehurst qualifier" />
    <InlineNotice
      title="Practice plan could not load"
      body="Try again in a moment."
      onRetry={noop}
    />
    <InlineNotice title="Messages could not refresh" covered />
  </div>
);
