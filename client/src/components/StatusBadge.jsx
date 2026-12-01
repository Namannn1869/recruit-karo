import React from 'react';

const STATUS_CLASS_MAP = {
  Open: 'badge-green',
  Closed: 'badge-gray',
  Applied: 'badge-blue',
  Screened: 'badge-purple',
  Shortlisted: 'badge-amber',
  Interview: 'badge-blue',
  Selected: 'badge-green',
  Rejected: 'badge-red',
  Parsed: 'badge-green',
  RequiresReview: 'badge-amber',
  Failed: 'badge-red',
};

export function StatusBadge({ status }) {
  const cls = STATUS_CLASS_MAP[status] || 'badge-gray';
  return <span className={`badge ${cls}`}>{status}</span>;
}

export function ScoreBadge({ score }) {
  if (score === null || score === undefined) {
    return <span className="badge badge-gray">Not Screened</span>;
  }
  let cls = 'badge-red';
  if (score >= 75) cls = 'badge-green';
  else if (score >= 50) cls = 'badge-amber';
  return <span className={`badge ${cls}`}>{score}/100</span>;
}
