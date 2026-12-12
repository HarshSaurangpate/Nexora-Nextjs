import React from 'react';
import PortalShell from '@/components/common/PortalShell';

export default function TeacherPortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <PortalShell role="teacher">{children}</PortalShell>;
}
