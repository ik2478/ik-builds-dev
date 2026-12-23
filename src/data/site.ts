// Everything personal lives here — edit this file to update the site.

export const site = {
  name: 'Ik Egharevba',
  domain: 'ikbuilds.dev',
  url: 'https://ikbuilds.dev',
  title: 'ikbuilds.dev — Ik Egharevba',
  description:
    'Ik Egharevba is a software engineer writing about AWS, Kubernetes and AI agents, with working code.',
  tagline:
    "Software engineer building in the cloud. I write about AWS and Kubernetes — what I'm learning, what breaks, and how I fix it",
  // Paste your newsletter provider's form URL (Buttondown, ConvertKit, Beehiiv…).
  // Leave empty to hide the email form and show RSS instead.
  newsletterAction: '',
};

export const socials = [
  { label: 'GitHub', href: 'https://github.com/ik2478' },
  { label: 'LinkedIn', href: 'https://www.linkedin.com/in/ik-egh1' }, // TODO: check your LinkedIn URL
  { label: 'X', href: 'https://x.com/ikbuilds' }, // TODO: check your X handle
  { label: 'RSS', href: '/rss.xml' },
];

export type Project = {
  name: string;
  description: string;
  tags: string[];
  // Short label next to the name, e.g. 'in progress'
  status?: string;
  code?: string;
  // Blog post about the project
  post?: string;
  live?: string;
  featured?: boolean;
};

export const projects: Project[] = [
  {
    name: 'Cloud Checkup',
    status: 'in progress',
    description:
      'Ask a question about your AWS account in plain English. An agent runs read-only checks and lists the resources at risk, with a fix for each. One check works today: wildcard IAM policies.',
    tags: ['Java', 'Spring AI', 'MCP', 'Bedrock', 'Kubernetes', 'Helm'],
    code: 'https://github.com/ik2478/cloud-checkup',
    post: '/blog/cloud-checkup-part-1/',
    featured: true,
  },
  {
    name: 'CloudCart',
    description:
      'A small online store on DynamoDB and S3 that you can run and test without an AWS account. It uses AWS Emulator locally and refuses to start if it might reach real AWS by accident.',
    tags: ['Java', 'Spring Boot', 'React', 'DynamoDB', 'S3', 'Docker'],
    code: 'https://github.com/ik2478/cloudcart',
    post: '/blog/cloudcart-on-aws-emulator/',
    featured: true,
  },
];

export type Talk = {
  kind: 'Speaker' | 'Attended';
  event: string;
  title?: string;
  location: string;
  year: string;
  link?: string;
  linkLabel?: string;
  // Optional YouTube video id for a recording of the talk
  youtubeId?: string;
};

// TODO: fill in the talk title, city and year.
export const talks: Talk[] = [
  {
    kind: 'Speaker',
    event: 'Midwest AWS Community Day',
    title: 'From On-prem to cloud:Practical lessons learnt After Migration',
    location: 'Indianapolis, IN',
    year: '2026',
    linkLabel: 'slides',
    youtubeId: 'fed6zlrWL6A',
  },
  {
    kind: 'Speaker',
    event: 'DMV AWS Community Day',
    title: 'From On-prem to cloud:Practical lessons learnt After Migration',
    location: 'Arlington, VA',
    year: '2026',
    linkLabel: 'slides',
    youtubeId: 'Xcbi5VADpO8',
  },
  {
    kind: 'Attended',
    event: 'KubeCon + CloudNativeCon',
    location: 'Salt Lake City, UT',
    year: '2026',
  },
];
