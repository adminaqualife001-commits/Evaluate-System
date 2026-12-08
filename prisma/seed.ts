/* Load mock data for testing. Run: npm run db:seed (or db:reset to also recreate tables). */
import { PrismaClient } from "@prisma/client";
import { loadMockData } from "../src/lib/mock";

const prisma = new PrismaClient();

loadMockData(prisma)
  .then((r) => console.log(`Mock data loaded: ${r.departments} departments, ${r.staff} staff, ${r.topics} topics, ${r.months} months, ${r.reports} daily reports, ${r.answers} answers.`))
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
