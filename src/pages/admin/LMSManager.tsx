import React, { useState, useEffect } from "react";
import { db, handleFirestoreError, OperationType } from "../../lib/firebase";
import { 
  collection, 
  onSnapshot, 
  addDoc, 
  doc, 
  updateDoc, 
  deleteDoc 
} from "firebase/firestore";
import { Button } from "../../components/ui/Button";
import { GraduationCap, Plus, Edit, Trash2, Eye, ShieldAlert, CheckCircle2 } from "lucide-react";
import { cn } from "../../lib/utils";

export default function LMSManager() {
  const [exams, setExams] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [isEditing, setIsEditing] = useState(false);
  const [editingExam, setEditingExam] = useState<any>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onSnapshot(collection(db, "exams"), (snapshot) => {
      setExams(snapshot.docs.map(d => ({ id: d.id, ...d.data() })));
      setLoading(false);
    }, (error) => {
      console.warn("Exams listener error:", error.message);
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  const handleSaveExam = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        ...editingExam,
        passingScore: Number(editingExam.passingScore) || 80
      };
      if (editingExam.id) {
        const { id, ...rest } = payload;
        await updateDoc(doc(db, "exams", id), rest);
      } else {
        await addDoc(collection(db, "exams"), {
          ...payload,
          createdAt: new Date().toISOString(),
          isPublished: true
        });
      }
      setIsEditing(false);
      setEditingExam(null);
      setStatusMsg("Training course saved.");
      setTimeout(() => setStatusMsg(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, "exams");
    }
  };

  const handleTogglePublish = async (id: string, current: boolean) => {
    try {
      await updateDoc(doc(db, "exams", id), { isPublished: !current });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `exams/${id}`);
    }
  };

  const handleDeleteExam = async (id: string) => {
    try {
      await deleteDoc(doc(db, "exams", id));
      setStatusMsg("Training module deleted.");
      setTimeout(() => setStatusMsg(null), 4000);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `exams/${id}`);
    }
  };

  return (
    <div className="space-y-12">
      <div className="flex items-center justify-between">
         <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-[#212E61] border border-[#212E61] rounded-2xl flex items-center justify-center text-[#CEA663] shadow-xl">
               <GraduationCap size={28} />
            </div>
            <div>
               <h3 className="text-2xl font-bold tracking-tight text-[#263044]">Training Academy Manager</h3>
               <p className="text-[#667085] text-xs font-medium mt-0.5">Courses &amp; Caregiver Certification</p>
            </div>
         </div>
         <Button 
            onClick={() => {
              setEditingExam({ title: "", category: "Care Standards", videoUrl: "", passingScore: 80, content: "", questions: [{ q: "", options: ["", "", "", ""], correctAnswer: "" }] });
              setIsEditing(true);
            }} 
            className="h-11 px-6 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white border-none text-xs font-bold gap-2 shadow-sm"
         >
            <Plus size={16} /> Create New Course
         </Button>
      </div>

      {statusMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-semibold">
          {statusMsg}
        </div>
      )}

      {isEditing ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 shadow-sm space-y-8">
           <div className="flex items-center justify-between border-b border-slate-100 pb-6">
              <h4 className="text-base font-bold text-[#212E61]">Course Editor</h4>
              <Button variant="ghost" onClick={() => setIsEditing(false)} className="text-xs font-semibold text-slate-500">Cancel</Button>
           </div>
           
           <form onSubmit={handleSaveExam} className="space-y-6">
              <div className="grid md:grid-cols-2 gap-6">
                 <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">Course Title</label>
                    <input 
                      type="text" 
                      value={editingExam.title || ""}
                      onChange={e => setEditingExam({...editingExam, title: e.target.value})}
                      className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-sm font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                 </div>
                 <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">Category</label>
                    <input 
                      type="text" 
                      value={editingExam.category || ""}
                      onChange={e => setEditingExam({...editingExam, category: e.target.value})}
                      className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-sm font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                 </div>
                 <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">Training Video Link</label>
                    <input 
                      type="text" 
                      placeholder="https://..."
                      value={editingExam.videoUrl || ""}
                      onChange={e => setEditingExam({...editingExam, videoUrl: e.target.value})}
                      className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-sm font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                    />
                 </div>
                 <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-slate-600">Passing Score (%)</label>
                    <input 
                      type="number" 
                      min={50}
                      max={100}
                      value={editingExam.passingScore ?? 80}
                      onChange={e => setEditingExam({...editingExam, passingScore: Number(e.target.value)})}
                      className="w-full h-12 bg-slate-50 border border-slate-200 rounded-xl px-4 text-sm font-medium focus:ring-2 focus:ring-blue-500 outline-none tabular-nums"
                    />
                 </div>
              </div>

              <div className="space-y-1.5">
                 <label className="text-xs font-semibold text-slate-600">Lesson Notes</label>
                 <textarea 
                    value={editingExam.content || ""}
                    onChange={e => setEditingExam({...editingExam, content: e.target.value})}
                    rows={4}
                    className="w-full bg-slate-50 border border-slate-200 rounded-xl p-4 text-sm font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                 />
              </div>

              <div className="space-y-6">
                 <h5 className="text-sm font-bold text-[#212E61] pt-2 border-t border-slate-100">Quiz Questions ({editingExam.questions.length})</h5>
                 {editingExam.questions.map((q: any, i: number) => (
                   <div key={i} className="p-6 bg-slate-50 border border-slate-200 rounded-2xl space-y-4">
                      <div className="space-y-1.5">
                         <label className="text-xs font-semibold text-slate-600">Question {i + 1}</label>
                         <input 
                           type="text" 
                           value={q.q}
                           onChange={e => {
                             const qs = [...editingExam.questions];
                             qs[i].q = e.target.value;
                             setEditingExam({...editingExam, questions: qs});
                           }}
                           className="w-full h-11 bg-white border border-slate-200 rounded-xl px-4 text-sm font-medium outline-none"
                         />
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                         {q.options.map((opt: string, optI: number) => (
                            <input 
                              key={optI}
                              type="text"
                              value={opt}
                              placeholder={`Option ${optI + 1}`}
                              onChange={e => {
                                const qs = [...editingExam.questions];
                                qs[i].options[optI] = e.target.value;
                                setEditingExam({...editingExam, questions: qs});
                              }}
                              className="w-full h-10 bg-white border border-slate-200 rounded-xl px-4 text-xs font-medium outline-none"
                            />
                         ))}
                      </div>
                      <div className="pt-1">
                         <label className="text-xs font-semibold text-slate-600">Correct Answer (Must match one option above)</label>
                         <input 
                           type="text" 
                           value={q.correctAnswer}
                           onChange={e => {
                             const qs = [...editingExam.questions];
                             qs[i].correctAnswer = e.target.value;
                             setEditingExam({...editingExam, questions: qs});
                           }}
                           className="w-full h-10 bg-white border border-emerald-200 rounded-xl px-4 text-xs font-bold text-emerald-700 outline-none mt-1.5"
                         />
                      </div>
                   </div>
                 ))}
                 <Button 
                   type="button" 
                   variant="outline"
                   onClick={() => {
                     const qs = [...editingExam.questions, { q: "", options: ["", "", "", ""], correctAnswer: "" }];
                     setEditingExam({...editingExam, questions: qs});
                   }}
                   className="w-full h-11 border-dashed border-slate-300 text-slate-600 text-xs font-semibold hover:bg-slate-50 rounded-xl"
                 >
                   Add Question
                 </Button>
              </div>

              <div className="flex gap-4 pt-6 border-t border-slate-100">
                 <Button type="submit" className="flex-1 h-12 rounded-xl bg-[#212E61] hover:bg-[#1A2550] text-white text-sm font-bold shadow-sm">
                    Save Course
                 </Button>
              </div>
           </form>
        </div>
      ) : (
        <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-6">
           {loading ? (
             <div className="col-span-full py-16 text-center text-xs font-semibold text-slate-400">Loading courses...</div>
           ) : exams.length === 0 ? (
             <div className="col-span-full py-16 text-center border-2 border-dashed border-slate-200 rounded-2xl">
                <ShieldAlert size={40} className="mx-auto text-slate-300 mb-3" />
                <p className="text-sm font-semibold text-slate-500">No courses added yet.</p>
             </div>
           ) : (
             exams.map(exam => (
               <div key={exam.id} className="bg-white border border-slate-200 p-6 rounded-2xl shadow-sm hover:shadow-md transition-shadow duration-150 group relative overflow-hidden">
                  <div className="relative z-10 flex flex-col h-full">
                     <div className="flex items-center justify-between mb-4">
                        <span className={cn(
                          "text-xs font-semibold",
                          exam.isPublished ? "text-emerald-700" : "text-slate-500"
                        )}>
                          {exam.isPublished ? "Live in School" : "Draft"}
                        </span>
                        <div className="flex items-center gap-1">
                           <Button onClick={() => { setEditingExam(exam); setIsEditing(true); }} variant="ghost" size="sm" className="h-8 w-8 p-0 rounded-lg hover:bg-slate-100"><Edit size={14} /></Button>
                           <Button onClick={() => handleDeleteExam(exam.id)} variant="ghost" size="sm" className="h-8 w-8 p-0 rounded-lg hover:bg-red-50 text-red-500"><Trash2 size={14} /></Button>
                        </div>
                     </div>
                     <h4 className="text-lg font-bold text-[#212E61] tracking-tight mb-1.5 group-hover:text-blue-700 transition-colors duration-150">{exam.title}</h4>
                     <p className="text-xs font-medium text-slate-500 mb-6 tabular-nums">{exam.questions?.length || 0} Quiz Questions</p>
                     
                     <div className="mt-auto pt-4 border-t border-slate-100 flex items-center justify-between">
                        <Button 
                          onClick={() => handleTogglePublish(exam.id, exam.isPublished)}
                          variant="ghost" 
                          className="p-0 h-auto text-xs font-semibold text-[#212E61] hover:bg-transparent hover:underline"
                        >
                           {exam.isPublished ? "Hide from Students" : "Show in School"}
                        </Button>
                        <CheckCircle2 size={16} className={cn("transition-colors duration-150", exam.isPublished ? "text-emerald-600" : "text-slate-300")} />
                     </div>
                  </div>
               </div>
             ))
           )}
        </div>
      )}
    </div>
  );
}
