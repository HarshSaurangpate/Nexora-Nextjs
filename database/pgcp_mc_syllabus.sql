-- ============================================================================
-- PGCP-MC (August 2026) Official Syllabus Modules (C-DAC ACTS Pune)
-- Populates course_modules for the PGCP-MC course.
-- ============================================================================

USE edusphere;

SET @mc_course_id = (SELECT id FROM courses WHERE course_code = 'PGCP-MC' LIMIT 1);

DELETE FROM course_modules WHERE course_id = @mc_course_id;

INSERT INTO course_modules (course_id, module_number, title, duration_hours, syllabus_content) VALUES
(
  @mc_course_id,
  1,
  'MC01-A: Operating System Concepts and Linux Programming',
  '30 Hours (16T + 14L)',
  'Objective: Build fundamental skills in Linux, shell scripting, and cloud computing concepts.
Prerequisites: Familiar with computer fundamentals.
Evaluation: Theory Exam (40%), Lab Exam (40%), Internal Assessment (20%).
Reference Books: Operating System Concepts (Silberschatz, Galvin & Gagne); Beginning Linux Programming (Neil Matthew).

Session 1 (2T) — OS Fundamentals:
• Role and functions of Operating Systems, Types of OS
• Process vs Program, Threads and multitasking basics

Session 2 (2T + 2L) — Core OS Internals:
• Memory management basics, File systems and storage basics
• Introduction to synchronization and deadlocks
• Linux as an operating system ecosystem

Session 3 (2T + 2L) — Linux Filesystem & Navigation:
• Linux distributions, Linux directory structure, Files and directories
• Absolute vs relative paths, Basic terminal navigation
• Commands: pwd, ls, cd, mkdir, rmdir, touch, cp, mv, rm, cat, clear, history

Session 4 (2T + 2L) — Text Processing & Process Basics:
• File viewing, text processing, searching, filtering, compression & archiving
• Process management basics, Help & documentation commands
• Commands: grep, sort, head, tail, wc, find, locate, diff, ps, kill, top, tar, zip, unzip, man

Session 5 (2T + 2L) — Users, Permissions & Networking:
• Linux users and groups, File permissions and ownership (chmod, chown, chgrp)
• Introduction to SSH and remote access, Basic networking concepts
• Commands: ping, ifconfig/ip, netstat basics

Session 6 (2T + 2L) — Shell Scripting:
• Introduction to shell scripting, Types of Linux shells, Bash basics
• Variables, command-line arguments, I/O handling (read, echo), Environment variables
• Conditionals (if-else, case), Loops (for, while), Functions
• Menu-driven scripts, File handling & backup automation scripts

Session 7 (2T + 2L) — Cloud Computing Fundamentals:
• Introduction to Cloud Computing, Traditional infrastructure vs Cloud
• Service models: IaaS, PaaS, SaaS; Public, Private and Hybrid cloud
• Introduction to virtualization and containers

Session 8 (2T + 2L) — AWS Cloud Hands-On:
• AWS ecosystem & global infrastructure; EC2, S3, and IAM overview
• Linux servers on cloud & deployment workflow
• Hands-On: Creating AWS Free Tier account, launching EC2 Linux instance, SSH connection & basic operations'
),
(
  @mc_course_id,
  2,
  'MC01-B: Database Technologies',
  '60 Hours (30T + 30L)',
  'Objective: Develop fundamental skills in database design, SQL programming, and NoSQL database operations.
Prerequisites: Computer Fundamentals.
Evaluation: Theory Exam (40%), Lab Exam (40%), Internal Assessment (20%).
Text Book: The Language of SQL (3rd Ed., Larry Rockoff).
Reference Books: Murach''s MySQL (4th Ed.); MongoDB: The Definitive Guide (3rd Ed.).

Sessions 1–3 (6T + 6L) — DBMS, Modeling & Normalization:
• Introduction to DBMS, RDBMS, Codd''s 12 rules
• Conceptual, Logical & Physical Data Models; ERD and Data Flow Diagrams (DFD)
• Normalization: 1NF, 2NF, 3NF, BCNF, and need for De-normalization

Session 4 (2T + 2L) — SQL Command Categories:
• DDL Commands: CREATE, ALTER, DROP, GRANT, REVOKE
• DML Commands: SELECT, INSERT, UPDATE, DELETE, TRUNCATE
• DCL / Transaction Commands: ROLLBACK, COMMIT

Sessions 5–7 (6T + 6L) — Functions, Grouping, Operators & Relational Algebra:
• Inbuilt & Number Functions (ABS, CEIL, etc.), Aggregate Functions (SUM, AVG, COUNT, MAX, MIN)
• GROUP BY, HAVING clauses, Set Operators (UNION, UNION ALL)
• LIKE, DISTINCT, ORDER BY, BETWEEN, AND/OR, IS NULL / IS NOT NULL, IN / NOT IN
• Relational Algebra: Selection, Projection, Union, Intersect, Minus

Sessions 8–11 (8T + 8L) — Constraints, Joins & Subqueries:
• Column data types, Creating/Altering/Dropping Constraints
• Joins: Equi, Inner, Outer, Natural, Cross Joins
• Subqueries, Subquery Joins, and Correlated Queries

Sessions 12–13 (4T + 4L) — Views, Indexes, Locks & Stored Procedures:
• Simple & Complex Views, Indexes & types of Indexes, Temporary Tables, Database Locks
• Stored Procedures: benefits, IN, OUT, and INOUT parameters

Sessions 14–15 (4T + 4L) — NoSQL & MongoDB:
• NoSQL Database types & features; Structured, Semi-structured & Unstructured data; RDBMS vs NoSQL
• MongoDB architecture, Command interface & Compass, Documents & Collections
• MongoDB CRUD operations (Create, Read, Update, Delete, Upsert), Aggregation pipeline & Data models'
),
(
  @mc_course_id,
  3,
  'MC02: Object Oriented Programming with Java',
  '150 Hours (60T + 60L + 30SL)',
  'Objective: Introduce Core Java programming and Object-Oriented design.
Prerequisites: Basic knowledge of any programming language.
Evaluation: Theory Exam (40%), Lab Exam (40%), Internal Assessment (20%).
Text Book: Programming with Java: Beginner to Advanced (7th Ed., Cay S. Horstmann).
Reference Books: Murach''s Java Programming (4th Ed.); Head First Java (3rd Ed.).

Sessions 1–3 — Java Basics & Control Flow:
• Java features, JVM Architecture, JDK, JRE, JDK tools (javac, java, jdb, javadoc)
• Data types, Variables, Constants, Operators, Type casting (widening/narrowing)
• Conditional & Control statements, Single & Multi-dimensional Arrays

Sessions 4–7 — Classes, Objects, Strings & Static Members:
• OOP concepts, Classes, Objects, Constructors (default/parameterized), this & super
• Methods, parameter passing, objects as parameters (Library Management System lab)
• String, StringBuffer, StringBuilder, String Pool, Enumerations
• Static variables & methods, Reference vs Primitive types

Sessions 8–12 — OOP Pillars, Abstraction & Memory Management:
• Encapsulation, Packages & Access Control (public, private, protected, default)
• Inheritance, IS-A relationship, Compile-time & Runtime Polymorphism (Overloading & Overriding)
• Abstract classes, Multiple Interfaces, Default/Static interface methods, Functional Interfaces (Java 8+)
• Memory Management, Garbage Collection, finalize(), final keyword, Inner Classes

Sessions 13–16 — Exceptions, File I/O & Core Packages:
• Exception hierarchy, try-catch-finally, throw/throws, Custom Exceptions, try-with-resources
• java.io File Handling, Byte & Character Streams, BufferedReader, PrintWriter, Object Serialization
• java.lang (Object, Math, System), Wrapper classes, java.util, LocalDate & Time API

Sessions 17–21 — Collections & Generics:
• Collection Hierarchy (Iterable, Collection, List, Set, Map)
• ArrayList, LinkedList, Vector, HashSet, LinkedHashSet, TreeSet, HashMap, TreeMap
• Comparable & Comparator sorting
• Generics: Generic classes/interfaces, Bounded types, Wildcards (?, extends, super)

Sessions 22–26 — Lambdas, Streams, Reflection & Multithreading:
• Lambda expressions, Built-in Functional Interfaces, Method & Constructor references
• Stream API: filter, map, flatMap, reduce, max, Collectors.groupingBy
• Dynamic method invocation, Annotations & retention policies
• Multithreading: Thread, Runnable, Synchronization, Locks, ConcurrentHashMap, CopyOnWriteArrayList, wait/notify

Sessions 27–30 — JDBC & Multi-Tier Architecture:
• JDBC drivers & architecture, Connection, Statement, PreparedStatement, ResultSet, Batch processing
• CallableStatement (Stored Procedures/Functions), Transactions
• Multi-tier DB applications using DAO, DTO, and Service layers'
),
(
  @mc_course_id,
  4,
  'MC03: Algorithms and Data Structures using Java',
  '90 Hours (30T + 30L + 30SL)',
  'Objective: Reinforce problem-solving techniques, Data Structure concepts, and algorithm analysis.
Prerequisites: Strong knowledge of Core Java along with OOP.
Evaluation: Theory Exam (40%), Lab Exam (40%), Internal Assessment (20%).
Text Book: Programming with Java (Cay S. Horstmann).
Reference Books: Data Structures and Algorithms in Java (Goodrich et al.); Algorithms (4th Ed., Sedgewick & Wayne).

Sessions 1–2 — Problem Solving & Algorithm Paradigms:
• Action plans, breaking solutions into steps, Asymptotic & Algorithm analysis
• Algorithm Paradigms: Divide & Conquer, Greedy, Dynamic Programming, Brute Force, Backtracking, Branch-and-Bound, Stochastic algorithms

Sessions 3–6 — Linear Data Structures & ADTs:
• Algorithm constructs, Abstract Data Types (ADTs)
• Arrays, Stacks, Queues, Circular Queues, Priority Queues, Deques
• Linked Lists: Singly, Doubly, Circular Linked Lists, Node-based storage with arrays

Sessions 7–8 — Trees:
• Tree terminology, Traversals, Ordered & Binary Trees, Complete Binary Trees
• Search Trees, Binary Search Trees (BST), Introduction to self-balancing trees & variants

Sessions 9–11 — Searching, Sorting & Complexity:
• Sequential Search & Binary Search with analysis
• Sorting: Selection, Insertion, Bubble, Heap, Merge, and Quick Sort + analysis
• Space & Time Complexity analysis, Real-world applications of Data Structures

Session 12 — Hashing:
• Hash tables & Hash functions, Collision Resolution
• Linear Probing, Quadratic Probing, Double Hashing, Insert & Delete operations

Sessions 13–15 — Graphs & Spanning Trees:
• Graph terminologies, Types, Adjacency Matrix & Adjacency List representations
• Traversals: Breadth First Search (BFS), Depth First Search (DFS)
• Shortest Path: Dijkstra''s algorithm, Floyd-Warshall all-pairs shortest path
• Minimum Spanning Trees: Prim''s algorithm, Kruskal''s algorithm'
),
(
  @mc_course_id,
  5,
  'MC04: Web Based Java Programming',
  '60 Hours (30T + 30L)',
  'Objective: Implement REST services using Spring Boot while handling data with Spring Data and consuming them in frontend applications.
Prerequisites: Sound knowledge of OOP and hands-on experience in Core Java.
Evaluation: Theory Exam (40%), Lab Exam (40%), Internal Assessment (20%).
Reference Book: Advanced Java Programming (Uttam Roy).

Sessions 1–4 — Maven & Spring Core:
• Maven build tool, Spring Framework overview & Spring 5 modules
• Inversion of Control (IoC), Dependency Injection (Setter, Constructor, Factory-method)
• Annotation-based configuration, Spring Core Container
• Bean scopes & lifecycle, Auto-wiring vs Explicit wiring (Field, Setter, Constructor)

Sessions 5–10 — Spring Boot, JPA & Spring Data:
• Spring Boot setup & execution, Stereotype annotations
• ORM & JPA annotations, Spring Data architecture
• Transaction management (@Transactional), Repository (DAO) & Service layers
• JPA ID generators, Spring Data query methods
• Entity Relationships (One-to-One, One-to-Many, Many-to-One, Many-to-Many), JPQL & Named queries

Sessions 11–15 — RESTful Web Services, Testing & Capstone:
• Web Services & REST Architecture, @Controller vs @RestController
• @RequestBody, @ResponseBody, ResponseEntity, Exception handling, Standard responses
• Content Negotiation, Versioning RESTful Services
• Consuming REST services in React frontend
• Unit testing Repository & Controller layers (mocking Service), Integration testing, Capstone implementation'
),
(
  @mc_course_id,
  6,
  'MC05: Mobile Programming (Android with Kotlin & Flutter)',
  '210 Hours (76T + 74L + 60SL)',
  'Objective: Effectively build native and cross-platform applications for mobile devices.
Prerequisites: Familiarity with programming concepts and OS basics.
Evaluation: Theory Exam (40%), Lab Exam (40%), Internal Assessment (20%).
Languages & Tools: Kotlin (Android Studio / IntelliJ IDEA), Dart (Flutter).
Text Book: Building Android Projects with Kotlin (Pankaj Kumar).
Reference Books: Professional Android Application Development (Reto Meier); Flutter & Dart Up and Running (Deepti Chopra); Flutter for Beginners (4th Ed.).

PART I — Android Programming with Kotlin (150 Hours: 52T + 48L + 50SL):
• Sessions 1–5 (Kotlin): Syntax, Null safety, Smart casts, OOP, Data/Sealed classes, Delegation, Lambdas, Higher-order & Scope functions, Generics, Extensions, Lazy/Lateinit
• Sessions 6–8 (Async & Serialization): Coroutines (suspend, launch/async, Dispatchers, withContext, Structured concurrency), Flow/StateFlow/SharedFlow, kotlinx.serialization & JSON
• Sessions 9–12 (Android Core & UI): Android Studio, Manifest, Gradle, Android Architecture & ART, Activity Lifecycle & Result APIs, XML UI & Layouts, Implicit/Explicit Intents, Intent Filters, Context, Navigation
• Sessions 13–16 (Jetpack Compose): Composable functions, State-driven UI, Column/Row/Box, Modifiers, Form controls, State management, Snackbar/Toast, Material Design 3
• Sessions 17–21 (Components & Storage): Fragments & Transactions, RecyclerView (Adapter/ViewHolder), ToolBar, ViewPager2, SharedPreferences, SQLite & Room with Coroutines, Content Providers
• Sessions 22–26 (Services, APIs & Publishing): Started/Bounded Services, Broadcast Receivers, Animations, Notifications, Fused Location & Google Maps, Bluetooth, Proximity Sensor, Retrofit REST & JSON, Push Notifications, MVVM Architecture, Publishing to Google Play Store

PART II — Flutter Cross-Platform Development (60 Hours: 26T + 24L + 10SL):
• Sessions 1–4 (Dart & Widgets): Flutter engine & SDK, Dart OOP/Null safety/Future/async-await, main()/runApp(), Widget tree, Stateless & Stateful widgets, setState(), Hot reload
• Sessions 5–8 (Layouts, Navigation & State): Row/Column/Flex/Expanded/Stack/ListView/GridView, Forms & validation, Navigator/Named routes/Bottom nav/Drawer/GoRouter, Custom widgets, Material theming, MediaQuery/LayoutBuilder, State Management (Provider & Riverpod)
• Sessions 9–13 (APIs, Storage, Firebase & Release): REST APIs with http package & FutureBuilder, JWT auth, Error/loading/connectivity handling, SharedPreferences & sqflite CRUD, Firebase Auth & FCM Push Notifications, Debug/Release APK & AAB builds, App signing'
),
(
  @mc_course_id,
  7,
  'MC06: Hybrid Mobile Apps Programming',
  '210 Hours (70T + 80L + 60SL)',
  'Objective: Build full-stack web and hybrid mobile applications using modern JavaScript, Node.js/Express, React, and React Native.
Prerequisites: Strong knowledge of OOP and programming concepts.
Evaluation: Theory Exam (40%), Lab Exam (40%), Internal Assessment (20%).
Text Books: Advanced Web Development with React (Mehul Mohal); React Native Cookbook (Jonathan Lebensold).

Sessions 1–4 — HTML5 & CSS3:
• HTML5 elements, Forms, Controls, Validation, Multimedia, Audio/Video, Canvas
• CSS3: Inline/Internal/External styling, Fonts, Box Model, ID & Class selectors

Sessions 5–9 — JavaScript & OOP JS:
• Variables, Scope, Strings, Numbers, Dates, Arrays & Array methods, Objects
• Operators, Control flow, Functions & Closures, DOM Events (onClick, onLoad, onSubmit, etc.)
• OOP in JavaScript (Constructors, Inheritance, Encapsulation, Abstraction, Polymorphism) & Validations

Sessions 10–11 — Tailwind CSS:
• Utility-first CSS, Colors, Spacing, Typography, Flexbox & Grid layouts
• Responsive breakpoints, Mobile-first design, UI components & styling utilities

Sessions 12–17 — Node.js & Express.js Backend:
• Node.js modules, Event-driven I/O, Developing Node.js web apps
• Express.js applications, Request/Response objects, Configuration, Password Encryption, JWT Authentication

Sessions 18–25 — React.js Frontend:
• SPA vs traditional sites, React Architecture, JSX, Functional Components, Hooks (useState, useEffect)
• Lists & Keys, Conditional rendering, Forms, REST API integration
• Context API, Tailwind with React, Redux Toolkit (Actions, Reducers, Store)

Sessions 26–35 — React Native Hybrid Mobile Apps & Deployment:
• React vs React Native, Emulator & device setup, Event handling & binding
• React Native Navigation (Static/Dynamic, Stack Navigation)
• Consuming backend APIs with Axios, Image upload/download, Camera & Gallery
• Timers, Animations, Gestures, Maps, Capstone Project
• Building Android (.apk/.aab) & iOS (.ipa) bundles, App signing, Play Store publishing'
),
(
  @mc_course_id,
  8,
  'MC07: AI on Mobile Platforms',
  '90 Hours (40T + 50L)',
  'Objective: Learn Machine Learning fundamentals and integrate/optimize ML models inside mobile applications.
Prerequisites: Native Android (Java/Kotlin) and iOS (Swift) development.
Evaluation: Theory Exam (40%), Lab Exam (40%), Internal Assessment (20%).
Reference Book: Mobile Artificial Intelligence Projects (Karthikeyan NG, Arun Padmanabhan, Matt R. Cole).

Sessions 1–4 — Python & Pandas Foundations:
• Python programming: data types, operators, control flow, functions, modules, file handling & exceptions
• Pandas: Series & DataFrames, CSV/Excel I/O, Data cleaning, preprocessing, filtering & grouping

Sessions 5–6 — Flask REST APIs for Mobile:
• Flask framework, Building RESTful JSON APIs, Testing with Postman
• Connecting Android mobile apps to Flask ML endpoints

Sessions 7–9 — Machine Learning & Mobile ML Frameworks:
• Introduction to ML: Supervised vs Unsupervised learning, mobile use cases (image recognition, recommendations)
• Overview of TensorFlow Lite & ML Kit; setting up TFLite in Android Studio

Sessions 10–13 — Mobile Data & Pre-Trained Models:
• Collecting & preprocessing sensor, camera, and audio data on mobile devices
• Using pre-trained models from TensorFlow Hub (image classification, object detection)
• Converting TensorFlow models to TensorFlow Lite (.tflite) and running inference in Android

Sessions 14–20 — Real-Time Inference, Optimization & Personalization:
• Real-time camera object detection & image classification; managing latency & memory
• Model Optimization: pruning & size reduction for mobile speed & battery efficiency
• Personalized user experiences, real-time feedback loops, and NLP text analysis for mobile recommendations'
),
(
  @mc_course_id,
  9,
  'MC08: Aptitude and Effective Communication',
  '120 Hours (40 Aptitude + 50 Effective Communication + 30SL)',
  'Objective: Equip candidates with industry-standard logical reasoning, quantitative aptitude, and professional communication skills.
Prerequisites: Foundational Mathematics and English Literacy.
Evaluation: Theory Exam (80%), Internal Assessment (20%) — Grade-based.
Reference Books: Quantitative Aptitude (R.S. Aggarwal); CAT Quantitative Aptitude (Arun Sharma); Analytical Reasoning (M.K. Pandey); Technical Communication (Raman & Sharma); How to Win Friends & Influence People (Dale Carnegie).

PART I — Aptitude (40 Hours, Sessions 1–20):
• Number System (Unit digit, Remainder, Divisibility, Cyclicity, LCM-HCF)
• Ratio & Proportion, Partnership, Percentage, Profit & Loss, Simple & Compound Interest
• Time, Speed & Distance, Trains, Time & Work, Wages, Pipes & Cisterns, Boats & Streams
• Averages, Mixtures & Alligations, Probability, Permutations & Combinations
• Number/Alphabetical/Repetitive Series, Blood Relations, Coding-Decoding, Seating Arrangement
• Syllogism, Venn Diagrams, Data Interpretation & Sufficiency, Ages, Clock & Calendar
• Ranking & Order, Direction Sense, Puzzles, Statements, Arguments, Conclusions & Assumptions

PART II — Effective Communication (50 Hours, Sessions 1–25):
• Fundamentals of Communication, Vocabulary, Pronunciation, Intonation & Accent
• Personality Development: First impressions, Etiquette, Body language, Ethics, Confidence & Psychometric analysis
• English Grammar: Parts of Speech, Tenses, Active/Passive Voice, Direct/Indirect Speech, Idioms, Synonyms & Antonyms
• Listening Skills & Voice & Accent (VNA) interview rounds, Reading Comprehension
• Writing Skills: Essay writing, Letter writing, Official emailing, Generative AI-assisted writing
• Public Speaking, Extempore, Presentation Skills (PPT), Group Discussions (GD)
• Personal & Online Interviews: Self-introduction, Elevator Pitch, Technical/HR Mock Interviews'
),
(
  @mc_course_id,
  10,
  'MC09: Capstone Project',
  '180 Hours (180L)',
  'Duration: 180 Lab Hours.
Evaluation: Internal Assessment / Project Evaluation (100 Marks) — Grade-based (Centralised Course End Examination).

Scope & Deliverables:
• End-to-end design, development, testing, and deployment of a real-world Mobile Computing application
• Integration of backend REST APIs (Spring Boot / Node.js / Flask), relational/NoSQL databases, and native/hybrid mobile UI (Android Kotlin, Flutter, or React Native)
• Optional integration of on-device AI/ML (TensorFlow Lite) or cloud deployment (AWS EC2/S3)
• Technical documentation, live demonstration, and viva voce evaluation'
);
