export interface OfficialCourseDefinition {
  code: string;
  title: string;
  category: string;
  thumbnailUrl: string;
  description: string;
}

export const OFFICIAL_COURSES: readonly OfficialCourseDefinition[] = [
  {
    code: 'PGCP-AC',
    title: 'Post Graduate Certificate Programme in Advanced Computing',
    category: 'Software Development',
    thumbnailUrl: '/uploads/thumbnails/cpac.jpg',
    description:
      'Comprehensive programme covering Core Java, Enterprise Java, Web Technologies, Database Systems, and Software Engineering.',
  },
  {
    code: 'PGCP-MC',
    title: 'Post Graduate Certificate Programme in Mobile Computing',
    category: 'Software Development',
    thumbnailUrl: '/uploads/thumbnails/cpmc.jpg',
    description:
      'Hands-on training in Android, iOS, cross-platform mobile development, REST APIs, and mobile UI/UX architecture.',
  },
  {
    code: 'PGCP-VLSI',
    title: 'Post Graduate Certificate Programme in VLSI Design',
    category: 'Electronics & Software',
    thumbnailUrl: '/uploads/thumbnails/cpvlsi.png',
    description:
      'Specialised programme covering Digital VLSI, HDL Verification, CMOS Design, Static Timing Analysis, and ASIC flows.',
  },
  {
    code: 'PGCP-ESD',
    title: 'Post Graduate Certificate Programme in Embedded Systems Design',
    category: 'Electronics & Software',
    thumbnailUrl: '/uploads/thumbnails/cpesd.jpg',
    description:
      'Deep dive into microcontrollers, RTOS, Embedded C, IoT protocols, and hardware-software co-design.',
  },
  {
    code: 'PGCP-AI',
    title: 'Post Graduate Certificate Programme in Artificial Intelligence',
    category: 'Artificial Intelligence & Data Science',
    thumbnailUrl: '/uploads/thumbnails/cpai.png',
    description:
      'Master machine learning, deep neural networks, natural language processing, computer vision, and generative AI.',
  },
  {
    code: 'PGCP-BDA',
    title: 'Post Graduate Certificate Programme in Big Data Analytics',
    category: 'Artificial Intelligence & Data Science',
    thumbnailUrl: '/uploads/thumbnails/cpbda.jpg',
    description:
      'Master Python, Apache Spark, Hadoop, data warehousing, machine learning pipelines, and analytics dashboards.',
  },
  {
    code: 'PGCP-ITISS',
    title:
      'Post Graduate Certificate Programme in IT Infrastructure, Systems and Security',
    category: 'Security & Blockchain',
    thumbnailUrl: '/uploads/thumbnails/cpitiss.jpg',
    description:
      'Learn Linux administration, cloud infrastructure, enterprise networking, DevOps, and cybersecurity defense.',
  },
  {
    code: 'PGCP-CSF',
    title: 'Post Graduate Certificate Programme in Cyber Security & Forensics',
    category: 'Security & Blockchain',
    thumbnailUrl: '/uploads/thumbnails/cpcsf.jpeg',
    description:
      'Hands-on training in ethical hacking, digital forensics, incident response, threat intelligence, and network defense.',
  },
] as const;

export const OFFICIAL_COURSE_CODES: readonly string[] = OFFICIAL_COURSES.map(
  (c) => c.code
);

export const OFFICIAL_COURSE_CODE_SET = new Set<string>(OFFICIAL_COURSE_CODES);

export const OFFICIAL_CATEGORY_ORDER: readonly string[] = [
  'Software Development',
  'Electronics & Software',
  'Artificial Intelligence & Data Science',
  'Security & Blockchain',
];

export const OFFICIAL_CATEGORY_BAR_STYLES: Record<string, string> = {
  'Software Development':
    'bg-[var(--nx-elevated)] border border-[var(--nx-border)] border-l-4 border-l-[#8B5CF6] text-[var(--nx-text-primary)]',
  'Electronics & Software':
    'bg-[var(--nx-elevated)] border border-[var(--nx-border)] border-l-4 border-l-[#10B981] text-[var(--nx-text-primary)]',
  'Artificial Intelligence & Data Science':
    'bg-[var(--nx-elevated)] border border-[var(--nx-border)] border-l-4 border-l-[#22D3EE] text-[var(--nx-text-primary)]',
  'Security & Blockchain':
    'bg-[var(--nx-elevated)] border border-[var(--nx-border)] border-l-4 border-l-[#F59E0B] text-[var(--nx-text-primary)]',
};

export function isOfficialCourseCode(code: string | null | undefined): boolean {
  if (!code) return false;
  return OFFICIAL_COURSE_CODE_SET.has(code.trim().toUpperCase());
}

export function sortCoursesCanonically<T extends { course_code: string }>(
  list: T[]
): T[] {
  return [...list].sort((a, b) => {
    const ia = OFFICIAL_COURSE_CODES.indexOf(a.course_code);
    const ib = OFFICIAL_COURSE_CODES.indexOf(b.course_code);
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.course_code.localeCompare(b.course_code);
  });
}

export function groupOfficialCoursesByCategory<
  T extends { course_code: string; category?: string | null },
>(list: T[]): Array<[string, T[]]> {
  const groups = new Map<string, T[]>();
  for (const item of list) {
    const cat = item.category?.trim() || 'Other Programmes';
    const existing = groups.get(cat) || [];
    existing.push(item);
    groups.set(cat, existing);
  }

  return Array.from(groups.entries())
    .sort(([a], [b]) => {
      const ia = OFFICIAL_CATEGORY_ORDER.indexOf(a);
      const ib = OFFICIAL_CATEGORY_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    })
    .map(([category, items]) => [category, sortCoursesCanonically(items)]);
}
