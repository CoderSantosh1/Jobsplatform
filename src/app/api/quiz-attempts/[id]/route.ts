import { NextResponse } from "next/server";
import connectDB from "@/lib/mongodb";
import Quiz from "@/lib/models/Quiz";
import Question from "@/lib/models/Question";
import QuizAttempt from "@/lib/models/QuizAttempt";
import { requireAdmin } from '@/lib/admin-guard';
import { invalidateQuizCache } from '@/lib/quiz-cache';

type Params = { id: string };

async function getParams(params: Promise<Params>) {
  return await params;
}

export async function GET(
  request: any,
  { params }: { params: Promise<Params> }
) {
  try {
    const { id } = await getParams(params);

    await connectDB();
    const attempt = await QuizAttempt.findById(id).populate({
      path: 'quizId',
      populate: {
        path: 'questions'
      }
    });


    if (!attempt) {
      return NextResponse.json(
        { error: "Quiz attempt not found" },
        { status: 404 }
      );
    }

    return NextResponse.json(attempt);
  } catch (error) {
    console.error("Error fetching quiz attempt:", error);
    return NextResponse.json(
      { error: "Failed to fetch quiz attempt" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: any,
  { params }: { params: Promise<Params> }
) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const { id } = await getParams(params);

    await connectDB();
    const quizData = await request.json();
    console.log("PUT request received for quiz ID:", id);
    console.log("Payload received:", quizData);

    // Update the quiz
    const quiz = await Quiz.findByIdAndUpdate(
      id,
      {
        title: quizData.title,
        description: quizData.description,
        category: quizData.category,
        subcategory: quizData.subcategory,
        timeLimit: quizData.timeLimit,
        totalMarks: quizData.totalMarks || 0,
      },
      { new: true }
    );

    console.log("Quiz after findByIdAndUpdate:", quiz);

    if (!quiz) {
      return NextResponse.json(
        { error: "Quiz not found" },
        { status: 404 }
      );
    }

    // Update or create questions
    for (const questionData of quizData.questions || []) {
      if (questionData._id) {
        // Update existing question
        await Question.findByIdAndUpdate(questionData._id, {
          text: questionData.text,
          options: questionData.options,
          correctAnswer: questionData.correctAnswer,
        });
      } else {
        // Create new question
        const newQuestion = new Question({
          quizId: quiz._id,
          text: questionData.text,
          options: questionData.options,
          correctAnswer: questionData.correctAnswer,
        });
        await newQuestion.save();
        // @ts-ignore: quiz.questions is a Mongoose array
        quiz.questions.push(newQuestion._id);
      }
    }

    await quiz.save();

    // Fetch the updated quiz with populated questions before sending the response
    const updatedQuiz = await Quiz.findById(quiz._id).populate("questions");
    invalidateQuizCache(String(id));
    console.log("Quiz before sending response:", updatedQuiz);

    return NextResponse.json(updatedQuiz);
  } catch (error) {
    console.error("Error updating quiz:", error);
    return NextResponse.json(
      { error: "Failed to update quiz" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: any,
  { params }: { params: Promise<Params> }
) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const { id } = await getParams(params);

    await connectDB();
    const quiz = await Quiz.findById(id);

    if (!quiz) {
      return NextResponse.json(
        { error: "Quiz not found" },
        { status: 404 }
      );
    }

    // Delete all questions associated with the quiz
    await Question.deleteMany({ quizId: id });

    // Delete all attempts associated with the quiz
    await QuizAttempt.deleteMany({ quizId: id });

    // Delete the quiz
    await quiz.deleteOne();
    invalidateQuizCache(String(id));

    return NextResponse.json({ message: "Quiz deleted successfully" });
  } catch (error) {
    console.error("Error deleting quiz:", error);
    return NextResponse.json(
      { error: "Failed to delete quiz" },
      { status: 500 }
    );
  }
}
