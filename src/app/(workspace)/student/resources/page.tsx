import { MemberLearning } from "@/components/member-learning";
import { previewMode } from "@/features/auth/config";
import { resources } from "@/features/preview/data";
import { ResourceList } from "@/components/learning";
import { PageTitle, Panel, EmptyState } from "@/components/ui";

export default async function ResourcesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; programme?: string; type?: string; page?: string }> }) {
  const query = await searchParams;
  if (!previewMode()) return <MemberLearning view="resources" search={typeof query.q === "string" ? query.q : ""}
    category={typeof query.category === "string" ? query.category : ""} programmeFilter={typeof query.programme==="string"?query.programme:""} fileType={typeof query.type==="string"?query.type:""} page={Math.min(10000, Math.max(1, Number.parseInt(query.page ?? "", 10) || 1))} />;
  return <><PageTitle eyebrow="Student workspace" title="Resources" description="Download sample worksheets and templates for the Data Governance Programme." />
    <div className="content-flow"><Panel className="content-panel"><form method="get" className="library-toolbar">
      <label className="field"><span>Search resource titles</span><input type="search" name="q" defaultValue={query.q ?? ""}/></label>
      <label className="field"><span>File type</span><select name="type" defaultValue={query.type ?? ""}><option value="">All types</option><option value="pdf">PDF</option><option value="csv">CSV</option></select></label>
      <button className="button button--primary" type="submit">Search library</button>
    </form></Panel><Panel className="wide-content">{resources.some(item=>item.title.toLowerCase().includes((typeof query.q==="string"?query.q:"").toLowerCase())&&(!query.type||item.url.endsWith("."+query.type)))?<ResourceList search={typeof query.q==="string"?query.q:""} type={typeof query.type==="string"?query.type:""}/>:<EmptyState title="No matching resources"/>}</Panel></div>
  </>;
}
