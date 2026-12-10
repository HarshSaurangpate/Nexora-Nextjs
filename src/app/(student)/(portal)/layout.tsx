import React from 'react';
import PortalShell from '@/components/common/PortalShell';

export default function StudentPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalShell role="student">{children}</PortalShell>;
}
